"""Pruebas del análisis (Dixon-Coles en producción y fichas de equipos)."""
import json
import sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np
import pytest

from analisis import dixon_coles as dc
from analisis.generar import a_football_data, generar
from analisis.tabla import fichas, temporada_de
from motor.datos import PartidoJugado
from motor.equipos import NOMBRES_APP

RAIZ = Path(__file__).parent.parent


def partido(fecha, local, visitante, gl, gv):
    return PartidoJugado(fecha, local, visitante, gl, gv, 0, 0, 0, 0, 0, 0, 0, 0)


@pytest.fixture(scope="module")
def modelo(jugados):
    return dc.DixonColes().ajustar(jugados, date(2026, 12, 1))


def test_igual_que_el_modelo_validado(jugados):
    """Producción debe dar exactamente lo mismo que el Dixon-Coles de la Fase 1b."""
    sys.path.insert(0, str(RAIZ / "validacion"))
    from modelos_nuevos import DixonColes as Validado
    hasta = date(2026, 12, 1)
    prod = dc.DixonColes().ajustar(jugados, hasta)
    val = Validado(xi=dc.XI).ajustar(jugados, hasta)
    for local, visitante in [("Barcelona", "Real Madrid"), ("Osasuna", "Villarreal"), ("Getafe", "Elche")]:
        assert np.allclose(prod.matriz(local, visitante)[0], val.matriz(local, visitante)[0], atol=1e-12)


def test_probabilidades_coherentes(modelo):
    pr = modelo.predecir("Sevilla", "Betis")
    assert pr.prob_local + pr.prob_empate + pr.prob_visitante == pytest.approx(1)
    assert 0 < pr.mas_2_5 < 1 and 0 < pr.ambos_marcan < 1
    probs = [q for *_, q in pr.marcadores]
    assert probs == sorted(probs, reverse=True) and len(probs) == 3


def test_no_usa_partidos_futuros(jugados):
    hasta = date(2026, 10, 1)
    a = dc.DixonColes().ajustar(jugados, hasta)
    b = dc.DixonColes().ajustar(jugados + [partido(hasta + timedelta(days=3), "Sevilla", "Betis", 9, 0)], hasta)
    assert np.allclose(a.matriz("Sevilla", "Betis")[0], b.matriz("Sevilla", "Betis")[0])


def test_sin_partidos_suficientes_no_predice():
    pocos = [partido(date(2026, 9, 1), "A", "B", 1, 0)] * 50
    assert not dc.DixonColes().ajustar(pocos, date(2026, 10, 1)).listo


def test_un_equipo_que_golea_tiene_mas_ataque():
    ps, d = [], date(2025, 1, 1)
    equipos = ["A", "B", "C", "D"]
    for k in range(40):
        for i, l in enumerate(equipos):
            for v in equipos[i + 1:]:
                gl = 3 if l == "A" else 1
                gv = 3 if v == "A" else 1
                ps.append(partido(d + timedelta(days=k), l, v, gl, gv))
    m = dc.DixonColes().ajustar(ps, d + timedelta(days=60))
    assert m.fuerza("A")[0] > 1.5 * m.fuerza("B")[0]


def test_fichas_de_equipos():
    f = date(2026, 9, 1)
    ps = [
        partido(f, "A", "B", 2, 0),
        partido(f + timedelta(days=7), "B", "A", 1, 1),
        partido(f + timedelta(days=14), "A", "C", 0, 3),
        partido(date(2026, 3, 1), "A", "B", 5, 0),  # temporada anterior: no cuenta
    ]
    t = fichas(ps, 2026, lambda n: n.lower())
    a = t["A"]
    assert (a["pj"], a["g"], a["e"], a["p"], a["gf"], a["gc"], a["pts"]) == (3, 1, 1, 1, 3, 4, 4)
    assert a["casa"]["pj"] == 2 and a["fuera"]["pj"] == 1
    assert [x["resultado"] for x in a["forma"]] == ["D", "E", "V"]  # del más reciente al más antiguo
    assert a["forma"][1] == {"fecha": "2026-09-08", "rival": "b", "en_casa": False, "marcador": "1-1", "resultado": "E"}
    assert a["porteria_cero_pct"] == pytest.approx(33.3)
    assert [t[e]["posicion"] for e in ("A", "C", "B")] == [1, 2, 3]  # 4, 3 y 1 puntos
    assert temporada_de(date(2027, 5, 1)) == 2026


def test_todos_los_nombres_de_la_app_se_reconocen():
    for fd, app in NOMBRES_APP.items():
        assert a_football_data(app) == fd


def test_generar(tmp_path):
    (tmp_path / "estadisticas").mkdir()
    for f in (RAIZ / "tests" / "datos").glob("2*.csv"):
        (tmp_path / "estadisticas" / f.name).write_text(f.read_text(encoding="utf-8"), encoding="utf-8")
    cuotas = {"partidos": [
        {"fecha": "2026-12-19T17:30:00.000Z", "local": "Osasuna", "visitante": "Villarreal"},
        {"fecha": "2026-12-20T17:30:00.000Z", "local": "Equipo Inventado", "visitante": "Betis"},
    ]}
    (tmp_path / "cuotas.json").write_text(json.dumps(cuotas), encoding="utf-8")
    d = generar(tmp_path, date(2026, 12, 16))
    assert d["modelo"]["listo"] and d["temporada"] == "2026/27"
    ok, desconocido = d["partidos"]
    assert ok["disponible"] and ok["prob_local"] + ok["prob_empate"] + ok["prob_visitante"] == pytest.approx(100, abs=0.2)
    assert desconocido == {**cuotas["partidos"][1], "disponible": False}
    assert len(d["equipos"]) == 20 and d["equipos"][0]["posicion"] == 1
    assert all(e["ataque"] for e in d["equipos"])


def test_otras_competiciones_sin_modelo(tmp_path):
    """Sin datos de la Premier, sus partidos se quedan sin modelo. La Champions nunca lo tiene."""
    (tmp_path / "estadisticas").mkdir()
    for f in (RAIZ / "tests" / "datos").glob("2*.csv"):
        (tmp_path / "estadisticas" / f.name).write_text(f.read_text(encoding="utf-8"), encoding="utf-8")
    cuotas = {"partidos": [
        {"liga": "LaLiga", "fecha": "2026-12-19T17:30:00.000Z", "local": "Osasuna", "visitante": "Villarreal"},
        # dos equipos españoles, pero en la Champions: sin probabilidades del modelo
        {"liga": "Champions League", "fecha": "2026-12-20T20:00:00.000Z", "local": "Betis", "visitante": "Villarreal"},
        {"liga": "Premier League", "fecha": "2026-12-20T15:00:00.000Z", "local": "Arsenal", "visitante": "Chelsea"},
    ]}
    (tmp_path / "cuotas.json").write_text(json.dumps(cuotas), encoding="utf-8")
    d = generar(tmp_path, date(2026, 12, 16))
    assert [p["disponible"] for p in d["partidos"]] == [True, False, False]


def test_premier_con_su_propio_modelo(tmp_path):
    """La Premier usa su propio modelo (sus partidos) y sus equipos llevan su liga."""
    (tmp_path / "estadisticas" / "premier").mkdir(parents=True)
    for f in (RAIZ / "tests" / "datos").glob("2*.csv"):
        (tmp_path / "estadisticas" / f.name).write_text(f.read_text(encoding="utf-8"), encoding="utf-8")
    for t in ("2526", "2627"):
        texto = (RAIZ / "validacion" / "datos_premier" / f"{t}.csv").read_text(encoding="utf-8-sig")
        (tmp_path / "estadisticas" / "premier" / f"{t}.csv").write_text(texto, encoding="utf-8")
    cuotas = {"partidos": [
        {"liga": "Premier League", "fecha": "2026-12-20T15:00:00.000Z", "local": "Manchester City", "visitante": "Tottenham"},
        {"liga": "LaLiga", "fecha": "2026-12-19T17:30:00.000Z", "local": "Osasuna", "visitante": "Villarreal"},
        {"liga": "Champions League", "fecha": "2026-12-20T20:00:00.000Z", "local": "Arsenal", "visitante": "Betis"},
        # un equipo de LaLiga en un partido de la Premier no se cuela con el modelo inglés
        {"liga": "Premier League", "fecha": "2026-12-20T15:00:00.000Z", "local": "Betis", "visitante": "Chelsea"},
    ]}
    (tmp_path / "cuotas.json").write_text(json.dumps(cuotas), encoding="utf-8")
    d = generar(tmp_path, date(2026, 12, 16))
    assert [p["disponible"] for p in d["partidos"]] == [True, True, False, False]
    city = d["partidos"][0]
    assert abs(city["prob_local"] + city["prob_empate"] + city["prob_visitante"] - 100) < 0.5
    assert city["prob_local"] > city["prob_visitante"]

    ligas = {e["liga"] for e in d["equipos"]}
    assert ligas == {"LaLiga", "Premier League"}
    premier = [e for e in d["equipos"] if e["liga"] == "Premier League"]
    assert {"Manchester City", "Tottenham", "Nottingham Forest"} <= {e["nombre"] for e in premier}
    assert [e["posicion"] for e in premier] == list(range(1, len(premier) + 1))
    # Las primeras fichas siguen siendo las de LaLiga (la app las enseña así)
    assert d["equipos"][0]["liga"] == "LaLiga"
    assert [x["liga"] for x in d["ligas"]] == ["LaLiga", "Premier League"]


def test_premier_nombres_iguales_en_rust_y_python():
    """Las tablas de equipos de la Premier son las mismas en src/modelo.rs y en motor/equipos.py."""
    import re
    from motor.equipos import EQUIPOS_PREMIER, NOMBRES_APP_PREMIER
    rust = (RAIZ / "src" / "modelo.rs").read_text(encoding="utf-8")
    bloque = rust[rust.index("const EQUIPOS_PREMIER"):rust.index("const NOMBRES_APP_PREMIER")]
    claves_rust = [(fd, re.findall(r'"([^"]+)"', ks)) for fd, ks in re.findall(r'\("([^"]+)", &\[([^\]]*)\]\)', bloque)]
    assert claves_rust == [(fd, ks) for fd, ks in EQUIPOS_PREMIER]
    bloque = rust[rust.index("const NOMBRES_APP_PREMIER"):rust.index("pub fn nombre_fd_liga")]
    assert dict(re.findall(r'\("([^"]+)", "([^"]+)"\)', bloque)) == NOMBRES_APP_PREMIER


def test_premier_nombres():
    from motor.equipos import fd_desde_app, nombre_fd_liga
    assert nombre_fd_liga("E0", "Manchester United") == "Man United"
    assert nombre_fd_liga("E0", "Sheffield Wednesday") == "Sheffield Weds"
    assert nombre_fd_liga("E0", "Real Madrid") is None
    assert nombre_fd_liga("SP1", "Arsenal") is None
    assert fd_desde_app("E0", "Nottingham Forest") == "Nott'm Forest"
    assert fd_desde_app("SP1", "Deportivo") == "La Coruna"
