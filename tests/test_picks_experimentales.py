"""Comprueba que el paso que añade los picks de la Serie A funciona de punta a punta:
genera picks bien formados y que el publicador los puede publicar y puntuar.
"""
import json
from datetime import date, datetime, timezone
from pathlib import Path

import pytest

pytest.importorskip("sklearn")

from analisis import picks_experimentales as px
from analisis.experimental import nombre_fd
from publicador.publicar import comprobar_resultados, publicar_picks
from motor.datos import leer_csv

RAIZ = Path(__file__).resolve().parent.parent


def _cuotas_con_serie_a():
    """Un cuotas.json de ejemplo: unos partidos de la Serie A con cuotas 1X2."""
    partidos = []
    for local, visit in [("Milan", "Empoli"), ("Inter Milano", "Hellas Verona"),
                         ("Juventus", "Lecce"), ("AS Roma", "Cagliari"), ("Napoli", "Monza")]:
        partidos.append({
            "liga": "Serie A", "fecha": "2027-01-12T19:00:00.000Z", "local": local, "visitante": visit,
            "mejor_local": {"cuota": 1.80, "casa": "bet365"}, "mejor_empate": {"cuota": 3.60, "casa": "Winamax"},
            "mejor_visitante": {"cuota": 1.85, "casa": "Betway"}, "numero_casas": 3,
            "suma_probabilidades": 1.05, "jugadores": []})
    # un partido con un equipo desconocido: no debe dar pick ni romper nada
    partidos.append({"liga": "Serie A", "fecha": "2027-01-12T19:00:00.000Z",
                     "local": "Equipo Raro", "visitante": "Otro Raro",
                     "mejor_local": {"cuota": 1.8, "casa": "bet365"}, "mejor_empate": {"cuota": 3.6, "casa": "bet365"},
                     "mejor_visitante": {"cuota": 1.85, "casa": "bet365"}, "numero_casas": 3,
                     "suma_probabilidades": 1.05, "jugadores": []})
    return {"actualizado": "2027-01-10T07:00:00Z", "picks": [], "historial": {}, "partidos": partidos, "tenis": []}


@pytest.fixture
def entorno(tmp_path, monkeypatch):
    # Copiamos las estadísticas de la Serie A (temporadas de la validación) al entorno de prueba
    (tmp_path / "validacion" / "datos_italia").mkdir(parents=True)
    for f in (RAIZ / "validacion" / "datos_italia").glob("*.csv"):
        (tmp_path / "validacion" / "datos_italia" / f.name).write_text(f.read_text(encoding="utf-8"), encoding="utf-8")
    (tmp_path / "estadisticas" / "italia").mkdir(parents=True)
    (tmp_path / "cuotas.json").write_text(json.dumps(_cuotas_con_serie_a(), ensure_ascii=False), encoding="utf-8")
    monkeypatch.setattr(px, "RAIZ", tmp_path)
    monkeypatch.setattr(px, "CARPETAS", ["estadisticas/italia", "validacion/datos_italia"])
    return tmp_path


def test_genera_picks_bien_formados(entorno):
    picks = px.generar(entorno, hoy=date(2027, 1, 10))
    assert picks, "no se generó ningún pick de la Serie A"
    assert len(picks) <= 3, "como mucho 3 picks por jornada"
    for p in picks:
        assert p["liga"] == "Serie A" and p["modelo"] == "comb-v1"
        assert p["categoria"] == "resultado" and p["apuesta"]["Resultado"] in ("1", "X", "2")
        assert 1.70 <= p["cuota"] <= 2.20
        assert nombre_fd(p["local"]) == p["local_fd"]       # el nombre fd casa con el de la app
        assert p["id_partido"].startswith("seriea-")
        assert set(p) >= {"id_partido", "fecha", "local", "visitante", "local_fd", "visitante_fd",
                          "texto", "categoria", "cuota", "casa", "probabilidad", "valor", "apuesta", "liga"}


def test_el_equipo_desconocido_no_da_pick(entorno):
    picks = px.generar(entorno, hoy=date(2027, 1, 10))
    assert all("Raro" not in p["local"] and "Raro" not in p["visitante"] for p in picks)


def test_el_publicador_los_publica_y_puntua(entorno):
    """Los picks de la Serie A se publican en Supabase y se puntúan con las estadísticas italianas."""
    picks = px.generar(entorno, hoy=date(2027, 1, 10))

    class Cliente:
        def __init__(self):
            self.picks, self.historial, self.resultados = [], [], []
        def leer(self, tabla, columnas, filtros=None):
            if tabla == "picks":
                return [{"id_partido": p["id_partido"], "local_fd": p["local_fd"],
                         "visitante_fd": p["visitante_fd"], "apuesta": p["apuesta"]} for p in self.picks]
            if tabla == "historial":
                return self.historial
            return []
        def insertar(self, tabla, fila):
            if tabla == "picks":
                fila["canonico_dict"] = json.loads(fila["canonico"])
                p = fila["canonico_dict"]
                self.picks.append(p)
                self.historial.append({"id": len(self.historial) + 1, "id_partido": p["id_partido"],
                                       "fecha_partido": p["fecha"], "local": p["local"], "visitante": p["visitante"],
                                       "hash": f"h{len(self.historial)}", "estado": "pendiente"})
            elif tabla == "resultados":
                self.resultados.append(fila)

    c = Cliente()
    publicar_picks(c, picks, datetime(2027, 1, 10, tzinfo=timezone.utc))
    assert len(c.picks) == len(picks)
    # El canónico de la Serie A lleva su modelo
    assert all(p["modelo"] == "comb-v1" and p["liga"] == "Serie A" for p in c.picks)

    # Resultados: inventamos que esos partidos ya se jugaron (en football-data)
    from motor.datos import PartidoJugado
    jugados = [PartidoJugado(fecha=date(2027, 1, 12), local=p["local_fd"], visitante=p["visitante_fd"],
                             goles_l=2, goles_v=0, tiros_l=0, tiros_v=0, tiros_puerta_l=0, tiros_puerta_v=0,
                             corners_l=0, corners_v=0, amarillas_l=0, amarillas_v=0)
               for p in picks]
    apuntados = comprobar_resultados(c, jugados, datetime(2027, 1, 15, tzinfo=timezone.utc))
    assert len(apuntados) == len(picks), "no se puntuaron todos los picks de la Serie A"
