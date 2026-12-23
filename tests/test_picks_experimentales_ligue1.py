"""Comprueba el paso que añade los picks de la Ligue 1: genera picks bien formados
(1X2 y goles) y el publicador los publica y puntúa.
"""
import json
from datetime import date, datetime, timezone
from pathlib import Path

import pytest

pytest.importorskip("sklearn")

from analisis import picks_experimentales_ligue1 as px
from analisis.experimental_ligue1 import nombre_fd
from motor.apuestas import comprobar, desde_json
from motor.datos import PartidoJugado
from publicador.publicar import comprobar_resultados, publicar_picks

RAIZ = Path(__file__).resolve().parent.parent


def _cuotas_con_ligue1():
    partidos = []
    for local, visit in [("Paris Saint-Germain", "FC Lorient"), ("AS Monaco", "FC Metz"),
                         ("Olympique Marseille", "FC Metz"), ("Olympique Lyonnais", "FC Lorient"),
                         ("LOSC Lille", "FC Lorient")]:
        partidos.append({
            "liga": "Ligue 1", "fecha": "2027-01-12T19:00:00.000Z", "local": local, "visitante": visit,
            "mejor_local": {"cuota": 1.55, "casa": "bet365"}, "mejor_empate": {"cuota": 4.00, "casa": "Winamax"},
            "mejor_visitante": {"cuota": 5.50, "casa": "Betway"},
            "mas_25": {"cuota": 1.80, "casa": "bet365"}, "menos_25": {"cuota": 2.00, "casa": "Winamax"},
            "numero_casas": 3, "suma_probabilidades": 1.05, "jugadores": []})
    # equipo desconocido: no debe dar pick ni romper nada
    partidos.append({"liga": "Ligue 1", "fecha": "2027-01-12T19:00:00.000Z",
                     "local": "Equipo Raro", "visitante": "Otro Raro",
                     "mejor_local": {"cuota": 1.8, "casa": "bet365"}, "mejor_empate": {"cuota": 3.6, "casa": "bet365"},
                     "mejor_visitante": {"cuota": 4.2, "casa": "bet365"},
                     "numero_casas": 3, "suma_probabilidades": 1.05, "jugadores": []})
    return {"actualizado": "2027-01-10T07:00:00Z", "picks": [], "historial": {}, "partidos": partidos, "tenis": []}


@pytest.fixture
def entorno(tmp_path, monkeypatch):
    (tmp_path / "validacion" / "datos_francia").mkdir(parents=True)
    for f in (RAIZ / "validacion" / "datos_francia").glob("*.csv"):
        (tmp_path / "validacion" / "datos_francia" / f.name).write_text(f.read_text(encoding="utf-8"), encoding="utf-8")
    (tmp_path / "estadisticas" / "francia").mkdir(parents=True)
    (tmp_path / "cuotas.json").write_text(json.dumps(_cuotas_con_ligue1(), ensure_ascii=False), encoding="utf-8")
    monkeypatch.setattr(px, "RAIZ", tmp_path)
    monkeypatch.setattr(px, "CARPETAS", ["estadisticas/francia", "validacion/datos_francia"])
    return tmp_path


def test_genera_picks_bien_formados(entorno):
    picks = px.generar(entorno, hoy=date(2027, 1, 10))
    assert picks, "no se generó ningún pick de la Ligue 1"
    assert len(picks) <= 5, "como mucho 5 picks por jornada"
    for p in picks:
        assert p["liga"] == "Ligue 1" and p["modelo"] == "comb-ligue1-v1"
        assert 1.50 <= p["cuota"] <= 1.90
        assert nombre_fd(p["local"]) == p["local_fd"]
        assert p["id_partido"].startswith("ligue1-")
        # la apuesta es 1X2 o más/menos goles, y se puede re-leer
        a = desde_json(p["apuesta"])
        if "Resultado" in p["apuesta"]:
            assert p["categoria"] == "resultado" and p["apuesta"]["Resultado"] in ("1", "X", "2")
        else:
            assert "MasMenos" in p["apuesta"] and p["apuesta"]["MasMenos"]["linea"] == 2.5
        assert set(p) >= {"id_partido", "fecha", "local", "visitante", "local_fd", "visitante_fd",
                          "texto", "categoria", "cuota", "casa", "probabilidad", "valor", "apuesta", "liga"}


def test_el_equipo_desconocido_no_da_pick(entorno):
    picks = px.generar(entorno, hoy=date(2027, 1, 10))
    assert all("Raro" not in p["local"] and "Raro" not in p["visitante"] for p in picks)


def test_un_pick_de_goles_se_puntua_bien():
    """Un pick de 'Más 2,5' se resuelve correctamente contra el resultado real."""
    pick = px.formatear({"fecha": "2027-01-12T19:00:00.000Z", "local": "Paris SG", "visitante": "Lorient",
                         "local_app": "Paris Saint-Germain", "visitante_app": "FC Lorient",
                         "mercado": "Más 2,5", "cuota": 1.80, "casa": "bet365",
                         "probabilidad": 0.62, "valor": 0.12})
    assert pick["apuesta"] == {"MasMenos": {"est": "Goles", "alcance": "Total", "linea": 2.5, "mas": True}}
    partido_3goles = PartidoJugado(fecha=date(2027, 1, 12), local="Paris SG", visitante="Lorient",
                                   goles_l=2, goles_v=1, tiros_l=0, tiros_v=0, tiros_puerta_l=0, tiros_puerta_v=0,
                                   corners_l=0, corners_v=0, amarillas_l=0, amarillas_v=0)
    partido_1gol = PartidoJugado(fecha=date(2027, 1, 12), local="Paris SG", visitante="Lorient",
                                 goles_l=1, goles_v=0, tiros_l=0, tiros_v=0, tiros_puerta_l=0, tiros_puerta_v=0,
                                 corners_l=0, corners_v=0, amarillas_l=0, amarillas_v=0)
    assert comprobar(desde_json(pick["apuesta"]), partido_3goles) is True   # 3 goles > 2,5 -> acierto
    assert comprobar(desde_json(pick["apuesta"]), partido_1gol) is False    # 1 gol -> fallo


def test_el_publicador_los_publica_y_puntua(entorno):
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
                p = json.loads(fila["canonico"])
                self.picks.append(p)
                self.historial.append({"id": len(self.historial) + 1, "id_partido": p["id_partido"],
                                       "fecha_partido": p["fecha"], "local": p["local"], "visitante": p["visitante"],
                                       "hash": f"h{len(self.historial)}", "estado": "pendiente"})
            elif tabla == "resultados":
                self.resultados.append(fila)

    c = Cliente()
    publicar_picks(c, picks, datetime(2027, 1, 10, tzinfo=timezone.utc))
    assert len(c.picks) == len(picks)
    assert all(p["modelo"] == "comb-ligue1-v1" and p["liga"] == "Ligue 1" for p in c.picks)

    jugados = [PartidoJugado(fecha=date(2027, 1, 12), local=p["local_fd"], visitante=p["visitante_fd"],
                             goles_l=2, goles_v=1, tiros_l=0, tiros_v=0, tiros_puerta_l=0, tiros_puerta_v=0,
                             corners_l=0, corners_v=0, amarillas_l=0, amarillas_v=0)
               for p in picks]
    apuntados = comprobar_resultados(c, jugados, datetime(2027, 1, 15, tzinfo=timezone.utc))
    assert len(apuntados) == len(picks), "no se puntuaron todos los picks de la Ligue 1"
