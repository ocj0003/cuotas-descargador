"""Pruebas del historial inalterable contra un PostgreSQL de verdad.

Necesitan la variable PG_TEST_DSN (en GitHub Actions se crea un PostgreSQL 16 para ellas).
Ejemplo: PG_TEST_DSN=postgresql://postgres:postgres@localhost:5432/postgres
"""
import json
import os
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest

psycopg = pytest.importorskip("psycopg")
DSN = os.environ.get("PG_TEST_DSN")
pytestmark = pytest.mark.skipif(not DSN, reason="sin PG_TEST_DSN no hay base de datos de pruebas")

from motor.datos import PartidoJugado  # noqa: E402
from publicador.canonico import huella, pick_canonico, verificar_cadena  # noqa: E402
from publicador.publicar import (comparar_con_registro, comprobar_resultados, guardar_registro,  # noqa: E402
                                 publicar_picks)

RAIZ = Path(__file__).resolve().parent.parent


class ClientePrueba:
    """Hace lo mismo que el cliente de Supabase, pero directamente contra PostgreSQL y con el rol service_role."""

    def __init__(self, conexion):
        self.c = conexion

    def leer(self, tabla, columnas="*", orden="id.asc", filtros=None):
        campo, sentido = orden.split(".")
        where, valores = "", []
        for col, cond in (filtros or {}).items():
            op, val = cond.split(".", 1)
            assert op == "eq"
            where += (" and " if where else " where ") + f"{col} = %s"
            valores.append(val)
        with self.c.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute(f"select {columnas} from public.{tabla}{where} order by {campo} {sentido}", valores)
            filas = cur.fetchall()
        self.c.commit()  # como Supabase: cada petición es una transacción aparte
        return [{k: (v.isoformat() if isinstance(v, datetime) else v) for k, v in f.items()} for f in filas]

    def insertar(self, tabla, fila):
        cols = list(fila)
        vals = [json.dumps(v) if isinstance(v, (dict, list)) else v for v in fila.values()]
        with self.c.cursor(row_factory=psycopg.rows.dict_row) as cur:
            cur.execute("set local role service_role")
            cur.execute(f"insert into public.{tabla} ({','.join(cols)}) values ({','.join(['%s'] * len(cols))}) returning *", vals)
            r = cur.fetchone()
        self.c.commit()
        return r


@pytest.fixture()
def bd():
    """Base de datos limpia con la migración aplicada."""
    with psycopg.connect(DSN, autocommit=True) as c:
        c.execute("drop view if exists public.estadisticas_por_categoria, public.estadisticas, public.historial")
        c.execute("drop table if exists public.resultados, public.picks")
        c.execute((RAIZ / "supabase" / "roles_para_pruebas.sql").read_text(encoding="utf-8"))
        c.execute((RAIZ / "supabase" / "migraciones" / "001_historial_inalterable.sql").read_text(encoding="utf-8"))
    conexion = psycopg.connect(DSN)
    yield conexion
    conexion.close()


def pick(id_partido="p1", segundos=3600, **cambios):
    fecha = (datetime.now(timezone.utc) + timedelta(seconds=segundos)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    p = {"id_partido": id_partido, "fecha": fecha, "local": "Sevilla", "visitante": "Racing de Santander",
         "local_fd": "Sevilla", "visitante_fd": "Santander", "texto": "Sevilla: menos de 2,5 goles",
         "categoria": "goles", "cuota": 1.57, "casa": "Betway", "probabilidad": 70.8, "valor": 11.2,
         "apuesta": {"MasMenos": {"est": "Goles", "alcance": "Local", "linea": 2.5, "mas": False}},
         "detalle": {"explicacion": "prueba"}}
    p.update(cambios)
    return p


def error_al(bd, sql, valores=None, rol=None):
    """Ejecuta SQL que debe fallar; devuelve el mensaje de error."""
    with bd.cursor() as cur:
        try:
            if rol:
                cur.execute(f"set local role {rol}")
            cur.execute(sql, valores)
        except psycopg.Error as e:
            bd.rollback()
            return str(e)
    bd.rollback()
    pytest.fail(f"Esto tenía que fallar y no ha fallado: {sql}")


# ---------------------------------------------------------------------
#  Reglas de la base de datos
# ---------------------------------------------------------------------

def test_guarda_pick_y_rellena_columnas(bd):
    cli = ClientePrueba(bd)
    r = cli.insertar("picks", {"canonico": pick_canonico(pick()), "detalle": {"x": 1}})
    assert r["id_partido"] == "p1" and r["texto"] == "Sevilla: menos de 2,5 goles"
    assert float(r["cuota"]) == 1.57 and r["liga"] == "LaLiga" and r["modelo"] == "actual-v1"
    assert r["hash_anterior"] is None and r["hash"] == huella(None, r["canonico"])


def test_la_hora_la_pone_la_base_de_datos(bd):
    cli = ClientePrueba(bd)
    r = cli.insertar("picks", {"canonico": pick_canonico(pick()), "creado_en": "2020-01-01T00:00:00Z"})
    assert r["creado_en"].year == datetime.now(timezone.utc).year  # no se puede fechar hacia atrás


def test_cadena_de_huellas(bd):
    cli = ClientePrueba(bd)
    for i in range(5):
        cli.insertar("picks", {"canonico": pick_canonico(pick(f"p{i}"))})
    filas = cli.leer("picks", "id,canonico,hash_anterior,hash")
    assert verificar_cadena(filas) == []
    assert filas[3]["hash_anterior"] == filas[2]["hash"]


def test_no_se_publica_despues_del_partido(bd):
    msg = error_al(bd, "insert into picks (canonico) values (%s)", [pick_canonico(pick(segundos=-60))])
    assert "publicado_antes_del_partido" in msg


def test_un_pick_por_partido(bd):
    cli = ClientePrueba(bd)
    cli.insertar("picks", {"canonico": pick_canonico(pick("p1"))})
    msg = error_al(bd, "insert into picks (canonico) values (%s)", [pick_canonico(pick("p1", cuota=1.80))])
    assert "id_partido" in msg


def test_pick_incompleto(bd):
    assert "incompleto" in error_al(bd, "insert into picks (canonico) values (%s)", ['{"id_partido":"x"}'])


@pytest.mark.parametrize("sql", ["update picks set cuota = 1.90", "update picks set detalle = '{}'",
                                 "delete from picks", "truncate picks cascade"])
@pytest.mark.parametrize("rol", [None, "service_role"])  # ni el administrador ni el programa
def test_no_se_puede_modificar_ni_borrar(bd, sql, rol):
    ClientePrueba(bd).insertar("picks", {"canonico": pick_canonico(pick())})
    msg = error_al(bd, sql, rol=rol)
    # al programa ya le para la falta de permiso; al administrador, la protección (trigger)
    assert "no se puede modificar ni borrar" in msg or (rol == "service_role" and "permission denied" in msg)


@pytest.mark.parametrize("rol", ["anon", "authenticated"])
def test_la_app_solo_puede_leer(bd, rol):
    ClientePrueba(bd).insertar("picks", {"canonico": pick_canonico(pick())})
    with bd.cursor() as cur:
        cur.execute(f"set local role {rol}")
        cur.execute("select count(*) from historial")
        assert cur.fetchone()[0] == 1
    bd.rollback()
    msg = error_al(bd, "insert into picks (canonico) values (%s)", [pick_canonico(pick("p2"))], rol=rol)
    assert "permission denied" in msg


def test_resultado_solo_despues_del_partido_y_con_su_huella(bd):
    cli = ClientePrueba(bd)
    p = cli.insertar("picks", {"canonico": pick_canonico(pick("p1", segundos=2))})
    canon = lambda h: json.dumps({"id_partido": "p1", "hash_pick": h, "estado": "acierto",
                                  "goles_local": 1, "goles_visitante": 0})
    assert "todavía no ha empezado" in error_al(bd, "insert into resultados (canonico) values (%s)", [canon(p["hash"])])
    time.sleep(3)
    assert "huella del pick no coincide" in error_al(bd, "insert into resultados (canonico) values (%s)", [canon("otra")])
    r = cli.insertar("resultados", {"canonico": canon(p["hash"])})
    assert r["estado"] == "acierto" and float(r["beneficio"]) == pytest.approx(0.57)
    msg = error_al(bd, "insert into resultados (canonico) values (%s)", [canon(p["hash"])])
    assert "pick_id" in msg  # un solo resultado por pick
    assert "no se puede modificar" in error_al(bd, "update resultados set estado = 'fallo'")


# ---------------------------------------------------------------------
#  El publicador completo
# ---------------------------------------------------------------------

def test_publicador_de_principio_a_fin(bd, tmp_path, monkeypatch):
    # los partidos de prueba empiezan en segundos: bajamos el margen de 5 minutos a 1 segundo
    monkeypatch.setattr("publicador.publicar.MARGEN_ANTES", timedelta(seconds=1))
    cli = ClientePrueba(bd)
    ahora = datetime.now(timezone.utc)
    picks = [pick("p1", segundos=2, texto="Sevilla: menos de 2,5 goles"),
             pick("p2", segundos=2, local="Getafe", local_fd="Getafe", visitante="Elche", visitante_fd="Elche",
                  texto="Getafe: menos de 2,5 goles"),
             pick("p3", segundos=60, local="Betis", local_fd="Betis"),
             pick("p4", segundos=-100)]  # ya empezado: no se publica
    assert publicar_picks(cli, picks, ahora) == ["p1", "p2", "p3"]
    assert publicar_picks(cli, picks, ahora) == []  # la segunda vez no repite nada

    time.sleep(3)
    hoy = datetime.now(timezone.utc).date()
    jugados = [
        PartidoJugado(hoy, "Sevilla", "Santander", 1, 0, 10, 8, 4, 2, 5, 3, 2, 1),  # 1 gol: menos de 2,5 -> acierto
        PartidoJugado(hoy, "Getafe", "Elche", 3, 1, 10, 8, 4, 2, 5, 3, 2, 1),       # 3 goles: más de 2,5 -> fallo
    ]
    despues = datetime.now(timezone.utc) + timedelta(hours=4)
    assert comprobar_resultados(cli, jugados, despues) == ["p1", "p2"]
    assert comprobar_resultados(cli, jugados, despues) == []  # no se apunta dos veces

    est = cli.leer("estadisticas", "*", orden="picks.asc")[0]
    assert (est["picks"], est["aciertos"], est["fallos"], est["pendientes"]) == (3, 1, 1, 1)
    assert float(est["beneficio_unidades"]) == pytest.approx(0.57 - 1)

    # copia en archivos + verificación
    assert guardar_registro(cli, tmp_path) == {"picks": [], "resultados": []}
    assert comparar_con_registro(cli, tmp_path) == []
    assert len((tmp_path / "picks.jsonl").read_text(encoding="utf-8").splitlines()) == 3


def test_detecta_trampa_del_administrador(bd, tmp_path):
    """Aunque el dueño desactive las protecciones y cambie un pick, se nota."""
    cli = ClientePrueba(bd)
    publicar_picks(cli, [pick("p1"), pick("p2"), pick("p3")], datetime.now(timezone.utc))
    guardar_registro(cli, tmp_path)
    with bd.cursor() as cur:
        cur.execute("alter table picks disable trigger user")
        cur.execute("update picks set canonico = replace(canonico, '1.57', '1.90') where id_partido = 'p2'")
        cur.execute("alter table picks enable trigger user")
    bd.commit()
    filas = cli.leer("picks", "id,canonico,hash_anterior,hash")
    assert any("no coincide con su contenido" in e for e in verificar_cadena(filas))
    assert any("ha cambiado" in p for p in comparar_con_registro(cli, tmp_path))


def test_no_publica_a_menos_de_5_minutos(bd):
    cli = ClientePrueba(bd)
    assert publicar_picks(cli, [pick("p1", segundos=120), pick("p2", segundos=600)], datetime.now(timezone.utc)) == ["p2"]
