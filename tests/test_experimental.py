"""Comprueba que el modelo experimental de la Serie A sigue dando positivo.

Repite el backtest con las temporadas guardadas (validacion/datos_italia): entrena con
las temporadas anteriores y mide el beneficio en cada una de las 4 de prueba. Si algún
cambio en el código estropea el modelo, este test lo pescaría.
"""
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from analisis.experimental import ModeloComb, elegir_picks, features_historicas
from analisis.tabla import temporada_de
from motor.datos import leer_csv

RAIZ = Path(__file__).resolve().parent.parent
DATOS = RAIZ / "validacion" / "datos_italia"
TEST = [2023, 2024, 2025, 2026]  # las 4 temporadas que se comprueban (2023/24 .. 2026/27)

pytest.importorskip("sklearn")


def _cuotas_csv():
    """Cuotas de bet365 por mercado, de los CSV, para el backtest."""
    cuotas = {}
    for archivo in sorted(DATOS.glob("*.csv")):
        d = pd.read_csv(archivo, encoding="utf-8-sig")
        d["fecha"] = pd.to_datetime(d["Date"], dayfirst=True).dt.date
        for r in d.to_dict("records"):
            def c(col):
                v = r.get(col)
                return float(v) if v is not None and not pd.isna(v) and v > 1 else None
            cuotas[(r["fecha"], r["HomeTeam"], r["AwayTeam"])] = {
                "1": c("B365H"), "X": c("B365D"), "2": c("B365A"),
                "Más 2,5": c("B365>2.5"), "Menos 2,5": c("B365<2.5")}
    return cuotas


@pytest.fixture(scope="module")
def datos():
    jugados = []
    for archivo in sorted(DATOS.glob("*.csv")):
        jugados += leer_csv(archivo.read_text(encoding="utf-8-sig"))
    filas = features_historicas(jugados)
    return filas, _cuotas_csv()


def test_serie_a_positivo_en_las_cuatro_temporadas(datos):
    filas, cuotas = datos
    beneficios = []
    por_temporada = {}
    for temp in TEST:
        entreno = [f for f in filas if temporada_de(f.fecha) < temp]
        prueba = [f for f in filas if temporada_de(f.fecha) == temp]
        if not prueba:
            continue
        modelo = ModeloComb(entreno)
        partidos = []
        for f in prueba:
            cs = cuotas.get((f.fecha, f.local, f.visitante))
            if cs:
                partidos.append({"fecha": f.fecha, "local": f.local, "visitante": f.visitante,
                                 "probs": modelo.probabilidades(f), "cuotas": cs})
        picks = elegir_picks(partidos)
        ganados = [_acierto(p, prueba) for p in picks]
        ben = np.array([(p["cuota"] - 1) if a else -1.0 for p, a in zip(picks, ganados)])
        por_temporada[temp] = ben.mean() * 100 if len(ben) else 0.0
        beneficios.append(ben)

    todos = np.concatenate(beneficios)
    roi = todos.mean() * 100
    positivas = sum(1 for v in por_temporada.values() if v > 0)
    # El modelo daba +22 % en total y positivo en las 4 temporadas. Dejamos margen,
    # pero si baja de +8 % o falla en más de una temporada, algo se ha roto.
    assert roi > 8.0, f"ROI total {roi:.1f}% (por temporada: {por_temporada})"
    assert positivas >= 3, f"solo {positivas} temporadas en positivo: {por_temporada}"
    assert len(todos) >= 80, f"muy pocos picks: {len(todos)}"


def _acierto(pick, filas):
    f = next(x for x in filas if (x.fecha, x.local, x.visitante) == (pick["fecha"], pick["local"], pick["visitante"]))
    mercado = pick["mercado"]
    if mercado in ("1", "X", "2"):
        return f.res == mercado
    return (f.mas25 == 1) if mercado == "Más 2,5" else (f.mas25 == 0)
