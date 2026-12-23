"""Modelo EXPERIMENTAL solo para la Ligue 1 (picks en pruebas).

A diferencia de la Serie A, este modelo usa un juego de entradas más rico:
  - Elo de los equipos,
  - goles esperados de Dixon-Coles,
  - forma reciente (puntos, goles a favor/en contra) y tiros a puerta,
y apuesta a DOS mercados: resultado 1X2 y más/menos 2,5 goles.

Elige picks con cuota 1,50-1,90, valor >= 8 % y como mucho 5 por jornada (los de más
valor). En la validación (3 temporadas completas) daba positivo en las tres.

AVISO HONESTO: esta configuración gana en la Ligue 1 pero PIERDE en otras ligas, lo
que es señal de sobreajuste. Va como EXPERIMENTAL. No toca LaLiga, Premier, Serie A
ni Bundesliga.
"""
from __future__ import annotations

import math
from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import date

import numpy as np
from sklearn.linear_model import LogisticRegression

from analisis.dixon_coles import DixonColes
from analisis.experimental import Elo, _a_fecha, _normalizar, jornada
from motor.datos import PartidoJugado

XI_DC = 0.0003
CUOTA_MIN = 1.50
CUOTA_MAX = 1.90
VALOR_MIN = 0.08
VALOR_MAX = 0.30
MAX_PICKS = 5
LIGA = "Ligue 1"
VENTANA_FORMA = 6  # últimos partidos para la forma reciente
MERCADOS = ("1", "X", "2", "Más 2,5", "Menos 2,5")

# OddsPapi -> football-data. El orden importa: lo específico primero (para no confundir
# "Paris Saint-Germain" con "Paris FC", ni "Saint-Étienne" con "Saint-Germain").
EQUIPOS_LIGUE_1 = [
    ("Paris SG", ["saintgermain", "parissg", "psg", "parissaintgermain"]),
    ("Paris FC", ["parisfc"]),
    ("St Etienne", ["etienne"]),
    ("Le Havre", ["havre"]),
    ("Le Mans", ["lemans"]),
    ("Marseille", ["marseille"]),
    ("Lyon", ["lyon", "olympiquelyonnais"]),
    ("Monaco", ["monaco"]),
    ("Lille", ["lille", "losc"]),
    ("Nice", ["nice", "ogcnice"]),
    ("Lens", ["lens"]),
    ("Rennes", ["rennes"]),
    ("Reims", ["reims"]),
    ("Nantes", ["nantes"]),
    ("Strasbourg", ["strasbourg"]),
    ("Montpellier", ["montpellier"]),
    ("Toulouse", ["toulouse"]),
    ("Brest", ["brest"]),
    ("Metz", ["metz"]),
    ("Clermont", ["clermont"]),
    ("Lorient", ["lorient"]),
    ("Auxerre", ["auxerre"]),
    ("Angers", ["angers"]),
    ("Troyes", ["troyes"]),
    ("Ajaccio", ["ajaccio"]),
]


def nombre_fd(nombre_oddspapi: str) -> str | None:
    """Nombre de football-data a partir del de OddsPapi, o None si no se reconoce."""
    n = "".join(c for c in _normalizar(nombre_oddspapi) if c.isalnum())
    for fd, claves in EQUIPOS_LIGUE_1:
        if any(c in n for c in claves):
            return fd
    return None


@dataclass
class Fila:
    fecha: date
    local: str
    visitante: str
    elo: float
    lh: float
    la: float
    res: str
    mas25: int
    forma: list  # [dif. puntos, dif. GF, dif. GC, dif. tiros puerta GF, dif. tiros puerta GC]


def _x(fila: Fila) -> list[float]:
    return [fila.elo / 100, math.log(fila.lh), math.log(fila.la)] + fila.forma


def _forma(jugados: list[PartidoJugado]) -> dict:
    """Forma reciente de cada partido, calculada SOLO con el pasado."""
    jugados = sorted(jugados, key=lambda p: p.fecha)
    hist: dict = defaultdict(lambda: deque(maxlen=VENTANA_FORMA))
    feats = {}
    for p in jugados:
        def media(eq, i):
            d = hist[eq]
            return sum(x[i] for x in d) / len(d) if d else 0.0
        feats[(p.fecha, p.local, p.visitante)] = [
            media(p.local, 0) - media(p.visitante, 0), media(p.local, 1) - media(p.visitante, 1),
            media(p.local, 2) - media(p.visitante, 2), media(p.local, 3) - media(p.visitante, 3),
            media(p.local, 4) - media(p.visitante, 4)]
        pl = 3 if p.goles_l > p.goles_v else 1 if p.goles_l == p.goles_v else 0
        pv = 3 if p.goles_v > p.goles_l else 1 if p.goles_v == p.goles_l else 0
        hist[p.local].append((pl, p.goles_l, p.goles_v, p.tiros_puerta_l, p.tiros_puerta_v))
        hist[p.visitante].append((pv, p.goles_v, p.goles_l, p.tiros_puerta_v, p.tiros_puerta_l))
    return feats


def features_historicas(jugados: list[PartidoJugado]) -> list[Fila]:
    """Para cada partido: Elo, goles esperados (DC) y forma reciente, solo con el pasado."""
    jugados = sorted(jugados, key=lambda p: p.fecha)
    forma = _forma(jugados)

    elo = Elo()
    por_dia: dict = {}
    for p in jugados:
        por_dia.setdefault(p.fecha, []).append(p)
    elo_dif: dict = {}
    for dia in sorted(por_dia):
        for p in por_dia[dia]:
            elo_dif[(p.fecha, p.local, p.visitante)] = elo.diferencia(p.local, p.visitante)
        for p in por_dia[dia]:
            elo.actualizar(p)

    dc, ultima = DixonColes(xi=XI_DC), None
    filas = []
    for p in jugados:
        j = jornada(p.fecha)
        if j != ultima:
            dc.ajustar(jugados, j)
            ultima = j
        if not dc.listo or not dc.conoce(p.local) or not dc.conoce(p.visitante):
            continue
        _, lh, la = dc.matriz(p.local, p.visitante)
        filas.append(Fila(
            fecha=p.fecha, local=p.local, visitante=p.visitante,
            elo=elo_dif[(p.fecha, p.local, p.visitante)], lh=lh, la=la,
            res="1" if p.goles_l > p.goles_v else "X" if p.goles_l == p.goles_v else "2",
            mas25=int(p.goles_l + p.goles_v > 2.5),
            forma=forma.get((p.fecha, p.local, p.visitante), [0, 0, 0, 0, 0])))
    return filas


class ModeloComb:
    """Regresión logística para 1X2 y para más/menos 2,5 goles, con entradas ricas."""

    def __init__(self, filas_entreno: list[Fila]):
        x = np.array([_x(f) for f in filas_entreno])
        self._res = LogisticRegression(C=10.0, max_iter=3000).fit(x, [f.res for f in filas_entreno])
        self._ou = LogisticRegression(C=10.0, max_iter=3000).fit(x, [f.mas25 for f in filas_entreno])

    def probabilidades(self, fila: Fila) -> dict[str, float]:
        X = np.array([_x(fila)])
        pr = dict(zip(self._res.classes_, self._res.predict_proba(X)[0]))
        po = dict(zip(self._ou.classes_, self._ou.predict_proba(X)[0]))
        return {"1": float(pr.get("1", 0.0)), "X": float(pr.get("X", 0.0)), "2": float(pr.get("2", 0.0)),
                "Más 2,5": float(po.get(1, 0.0)), "Menos 2,5": float(po.get(0, 0.0))}


def elegir_picks(partidos: list[dict]) -> list[dict]:
    """Por jornada, el mejor mercado (por valor) de cada partido; los MAX_PICKS de más valor.

    Cada partido: fecha, local, visitante, local_app, visitante_app, probs (mercado->prob),
    cuotas (mercado->cuota) y casas (mercado->casa).
    """
    por_jornada: dict = defaultdict(list)
    for p in partidos:
        por_jornada[jornada(p["fecha"])].append(p)

    picks = []
    for j in sorted(por_jornada):
        candidatos = []
        for p in por_jornada[j]:
            mejor = None
            for mercado in MERCADOS:
                cuota = p["cuotas"].get(mercado)
                prob = p["probs"].get(mercado)
                if cuota is None or not (CUOTA_MIN <= cuota <= CUOTA_MAX) or prob is None:
                    continue
                valor = prob * cuota - 1
                if VALOR_MIN <= valor <= VALOR_MAX and (mejor is None or valor > mejor["valor"]):
                    mejor = {"fecha": p["fecha"], "local": p["local"], "visitante": p["visitante"],
                             "local_app": p.get("local_app", p["local"]),
                             "visitante_app": p.get("visitante_app", p["visitante"]),
                             "mercado": mercado, "cuota": cuota, "casa": p.get("casas", {}).get(mercado),
                             "probabilidad": prob, "valor": valor}
            if mejor:
                candidatos.append(mejor)
        candidatos.sort(key=lambda c: -c["valor"])
        picks += candidatos[:MAX_PICKS]
    return picks


def picks_ligue1(jugados: list[PartidoJugado], proximos: list[dict], hoy: date) -> list[dict]:
    """Entrena con lo jugado y elige los picks de los próximos partidos de la Ligue 1."""
    filas = features_historicas(jugados)
    if len(filas) < 150:
        return []
    modelo = ModeloComb(filas)
    forma = _forma(jugados + [
        PartidoJugado(fecha=_a_fecha(p["fecha"]), local=p["local"], visitante=p["visitante"],
                      goles_l=0, goles_v=0, tiros_l=0, tiros_v=0, tiros_puerta_l=0, tiros_puerta_v=0,
                      corners_l=0, corners_v=0, amarillas_l=0, amarillas_v=0)
        for p in proximos])
    dc = DixonColes(xi=XI_DC)
    dc.ajustar(jugados, hoy)
    elo = Elo()
    for p in sorted(jugados, key=lambda p: p.fecha):
        elo.actualizar(p)

    partidos = []
    for p in proximos:
        if not dc.conoce(p["local"]) or not dc.conoce(p["visitante"]):
            continue
        _, lh, la = dc.matriz(p["local"], p["visitante"])
        f = Fila(fecha=_a_fecha(p["fecha"]), local=p["local"], visitante=p["visitante"],
                 elo=elo.diferencia(p["local"], p["visitante"]), lh=lh, la=la, res="", mas25=0,
                 forma=forma.get((_a_fecha(p["fecha"]), p["local"], p["visitante"]), [0, 0, 0, 0, 0]))
        partidos.append({"fecha": p["fecha"], "local": p["local"], "visitante": p["visitante"],
                         "local_app": p["local_app"], "visitante_app": p["visitante_app"],
                         "probs": modelo.probabilidades(f), "cuotas": p["cuotas"], "casas": p["casas"]})
    return elegir_picks(partidos)
