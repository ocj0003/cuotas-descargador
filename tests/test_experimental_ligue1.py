"""Comprueba que el modelo experimental de la Ligue 1 sigue dando positivo.

Backtest sobre las temporadas guardadas (validacion/datos_francia): entrena con las
anteriores y mide el beneficio en cada temporada completa. Si un cambio estropea el
modelo, este test lo pesca.
"""
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from analisis.experimental_ligue1 import ModeloComb, elegir_picks, features_historicas
from analisis.tabla import temporada_de
from motor.datos import leer_csv

RAIZ = Path(__file__).resolve().parent.parent
DATOS = RAIZ / "validacion" / "datos_francia"
COMPLETAS = [2023, 2024, 2025]  # 3 temporadas completas (2023/24, 2024/25, 2025/26)
M1X2 = ("1", "X", "2")

pytest.importorskip("sklearn")


def _cuotas_csv():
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
    return features_historicas(jugados), _cuotas_csv()


def _acierto(pick, porfila):
    f = porfila[(pick["fecha"], pick["local"], pick["visitante"])]
    m = pick["mercado"]
    if m in M1X2:
        return f.res == m
    return (f.mas25 == 1) if m == "Más 2,5" else (f.mas25 == 0)


def test_ligue1_positivo_en_las_tres_temporadas(datos):
    filas, cuotas = datos
    porfila = {(f.fecha, f.local, f.visitante): f for f in filas}
    por_temp, todos = {}, []
    for temp in COMPLETAS:
        entreno = [f for f in filas if temporada_de(f.fecha) < temp]
        prueba = [f for f in filas if temporada_de(f.fecha) == temp]
        if len(entreno) < 150 or not prueba:
            continue
        modelo = ModeloComb(entreno)
        partidos = []
        for f in prueba:
            cs = {m: v for m, v in (cuotas.get((f.fecha, f.local, f.visitante)) or {}).items() if v}
            if cs:
                partidos.append({"fecha": f.fecha, "local": f.local, "visitante": f.visitante,
                                 "probs": modelo.probabilidades(f), "cuotas": cs, "casas": {}})
        picks = elegir_picks(partidos)
        ben = np.array([(p["cuota"] - 1) if _acierto(p, porfila) else -1.0 for p in picks])
        por_temp[temp] = ben.mean() * 100 if len(ben) else 0.0
        todos.append(ben)

    total = np.concatenate(todos)
    roi = total.mean() * 100
    positivas = sum(1 for v in por_temp.values() if v > 0)
    assert positivas == 3, f"solo {positivas}/3 temporadas en positivo: {por_temp}"
    assert roi > 3.0, f"ROI total {roi:.1f}% (por temporada: {por_temp})"
    assert len(total) >= 90, f"muy pocos picks: {len(total)}"
