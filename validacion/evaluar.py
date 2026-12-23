"""Fase 1b: comparación de modelos con validación temporal (walk-forward).

- 2022/23: calentamiento (Elo empieza de cero, primeros históricos).
- 2023/24: validación -> se eligen los parámetros de cada modelo.
- 2024/25, 2025/26, 2026/27: prueba. Nada de estas temporadas se usa para ajustar.
Cada predicción usa solo partidos jugados antes de ese partido (o de su jornada).
"""
import json
import math
import os
import sys
from datetime import date, timedelta

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

from pathlib import Path
AQUI = Path(__file__).parent
sys.path.insert(0, str(AQUI.parent))  # para importar motor/ desde la raíz del repositorio
from motor.apuestas import Alcance, MasMenos, Resultado  # noqa: E402
from motor.datos import leer_csv  # noqa: E402
from motor.modelo import Estadistica, prever  # noqa: E402

from modelos_nuevos import DixonColes, Elo, probabilidades_matriz  # noqa: E402

ARCHIVOS = {"2022/23": "2223.csv", "2023/24": "2324.csv", "2024/25": "2425.csv",
            "2025/26": "2526.csv", "2026/27": "2627.csv"}
VALIDACION = ["2023/24"]
PRUEBA = ["2024/25", "2025/26", "2026/27"]
# Liga que se prueba: LIGA=premier usa los CSV de la Premier (validacion/datos_premier),
# LIGA=italia los de la Serie A y LIGA=alemania los de la Bundesliga.
# Sin LIGA se prueba LaLiga, como siempre. Los parámetros de los modelos NO cambian.
LIGA = os.environ.get("LIGA", "laliga")
if LIGA not in ("laliga", "premier", "italia", "alemania"):
    raise SystemExit(f"LIGA desconocida: {LIGA}")
SUFIJO = "" if LIGA == "laliga" else f"_{LIGA}"
CARPETA = AQUI / ("datos" if LIGA == "laliga" else f"datos_{LIGA}")

# ---------------------------------------------------------------------
#  Datos
# ---------------------------------------------------------------------
jugados, filas = [], []
for temporada, archivo in ARCHIVOS.items():
    texto = open(f"{CARPETA}/{archivo}", encoding="utf-8-sig").read()
    ps = leer_csv(texto)
    jugados += ps
    d = pd.read_csv(f"{CARPETA}/{archivo}", encoding="utf-8-sig")
    d["fecha"] = pd.to_datetime(d["Date"], dayfirst=True).dt.date
    d["temporada"] = temporada
    filas.append(d.copy())
jugados.sort(key=lambda p: p.fecha)
df = pd.concat(filas, ignore_index=True)
cuotas = {(r["fecha"], r["HomeTeam"], r["AwayTeam"]): r for r in df.to_dict("records")}


def jornada(f: date) -> date:
    """Martes de la semana del partido (las jornadas van de martes a lunes)."""
    return f - timedelta(days=(f.weekday() - 1) % 7)


def cuota(r, col):
    v = r.get(col)
    return float(v) if v is not None and not pd.isna(v) and v > 1 else None


# ---------------------------------------------------------------------
#  Predicciones de cada modelo
# ---------------------------------------------------------------------
def predecir(xis=(0.002,), ks=(20.0,), temporadas=["2022/23"] + VALIDACION + PRUEBA):
    temporada_de = {(p.fecha, p.local, p.visitante): t for (p, t) in
                    ((p, cuotas[(p.fecha, p.local, p.visitante)]["temporada"]) for p in jugados)}
    objetivo = [p for p in jugados if temporada_de[(p.fecha, p.local, p.visitante)] in temporadas]

    # Elo: se recorre toda la historia en orden; se predice antes de actualizar ese día
    elos = {k: Elo(k=k) for k in ks}
    elo_dif = {k: {} for k in ks}
    por_dia = {}
    for p in jugados:
        por_dia.setdefault(p.fecha, []).append(p)
    for dia in sorted(por_dia):
        for k, e in elos.items():
            for p in por_dia[dia]:
                elo_dif[k][(p.fecha, p.local, p.visitante)] = e.diferencia(p.local, p.visitante)
            for p in por_dia[dia]:
                e.actualizar(p)

    # Dixon-Coles: se ajusta una vez por jornada con lo jugado antes de esa jornada
    dc = {xi: {} for xi in xis}
    for xi in xis:
        modelo, ultima = DixonColes(xi=xi), None
        for p in objetivo:
            j = jornada(p.fecha)
            if j != ultima:
                modelo.ajustar(jugados, j)
                ultima = j
            if not modelo.listo:
                continue
            m, lam, mu = modelo.matriz(p.local, p.visitante)
            dc[xi][(p.fecha, p.local, p.visitante)] = (probabilidades_matriz(m), lam, mu)

    registros = []
    for p in jugados:
        clave = (p.fecha, p.local, p.visitante)
        r = cuotas[clave]
        prev = prever(jugados, p.local, p.visitante, p.fecha)
        if prev is None:
            continue
        lh, la = prev.media(Estadistica.Goles)
        reg = {
            "fecha": p.fecha, "temporada": r["temporada"], "jornada": jornada(p.fecha),
            "local": p.local, "visitante": p.visitante,
            "res": "1" if p.goles_l > p.goles_v else "X" if p.goles_l == p.goles_v else "2",
            "mas25": int(p.goles_l + p.goles_v > 2.5),
            "act_1": prev.probabilidad(Resultado("1")), "act_X": prev.probabilidad(Resultado("X")),
            "act_2": prev.probabilidad(Resultado("2")),
            "act_mas": prev.probabilidad(MasMenos(Estadistica.Goles, Alcance.Total, 2.5, True)),
            "act_lh": lh, "act_la": la,
        }
        for k in ks:
            reg[f"elo_dif_{k}"] = elo_dif[k][clave]
        for xi in xis:
            if clave in dc[xi]:
                pr, lam, mu = dc[xi][clave]
                reg.update({f"dc{xi}_1": pr["1"], f"dc{xi}_X": pr["X"], f"dc{xi}_2": pr["2"],
                            f"dc{xi}_mas": pr["Mas 2,5"], f"dc{xi}_lh": lam, f"dc{xi}_la": mu})
        # cuotas: bet365 antes del partido y Pinnacle al cierre (el "mercado")
        for nombre, cols in {"b365": ("B365H", "B365D", "B365A", "B365>2.5", "B365<2.5"),
                             "pin": ("PSCH", "PSCD", "PSCA", "PC>2.5", "PC<2.5")}.items():
            c = [cuota(r, col) for col in cols]
            reg.update({f"{nombre}_c1": c[0], f"{nombre}_cX": c[1], f"{nombre}_c2": c[2],
                        f"{nombre}_cmas": c[3], f"{nombre}_cmenos": c[4]})
            if all(c[:3]):
                s = sum(1 / x for x in c[:3])
                reg.update({f"{nombre}_1": 1 / c[0] / s, f"{nombre}_X": 1 / c[1] / s, f"{nombre}_2": 1 / c[2] / s})
            if c[3] and c[4]:
                reg[f"{nombre}_mas"] = (1 / c[3]) / (1 / c[3] + 1 / c[4])
        registros.append(reg)
    return pd.DataFrame(registros)


# ---------------------------------------------------------------------
#  Modelos que se entrenan con temporadas anteriores (walk-forward por temporada)
# ---------------------------------------------------------------------
# Valores que se prueban en la validación (2023/24)
XIS = (0.0003, 0.0006, 0.001, 0.002, 0.003)  # Dixon-Coles: cuánto pesan menos los partidos antiguos
KS = (1.0, 2.0, 3.0, 5.0, 10.0)               # Elo: cuánto se mueve el rating en cada partido

ORDEN = ["2022/23", "2023/24", "2024/25", "2025/26", "2026/27"]


def por_temporada(d, columnas_x, nombre, multinomial=True):
    """Ajusta una regresión logística con TODO lo anterior a cada temporada y predice esa temporada."""
    salida = pd.DataFrame(index=d.index)
    for t in VALIDACION + PRUEBA:
        entreno = d[d.temporada.map(ORDEN.index) < ORDEN.index(t)].dropna(subset=columnas_x)
        prueba = d[(d.temporada == t)].dropna(subset=columnas_x)
        x_e, x_p = entreno[columnas_x].values, prueba[columnas_x].values
        if multinomial:
            m = LogisticRegression(C=10.0, max_iter=2000).fit(x_e, entreno.res.values)
            pr = m.predict_proba(x_p)
            for i, c in enumerate(m.classes_):
                salida.loc[prueba.index, f"{nombre}_{c}"] = pr[:, i]
        else:
            m = LogisticRegression(C=10.0, max_iter=2000).fit(x_e, entreno.mas25.values)
            salida.loc[prueba.index, f"{nombre}_mas"] = m.predict_proba(x_p)[:, 1]
    return salida


if __name__ == "__main__":
    d = predecir(XIS, KS)
    d.to_pickle(AQUI / f"predicciones{SUFIJO}.pkl")
    print(len(d), "partidos con predicción;", d.groupby("temporada").size().to_dict())
