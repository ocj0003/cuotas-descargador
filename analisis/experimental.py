"""Modelo EXPERIMENTAL solo para la Serie A (picks en pruebas).

Combina tres cosas (modelo "comb" de la validación):
  - Elo de los equipos,
  - goles esperados de Dixon-Coles,
  - una regresión logística que junta lo anterior y da la probabilidad de 1/X/2 y de +/- 2,5 goles.

Se entrena con las temporadas pasadas de la Serie A y elige picks con cuota 1,70-2,20
y valor >= 8 %. En la validación daba positivo en las 4 temporadas probadas, pero es
un modelo ajustado a la Serie A (pierde en otras ligas): por eso va como EXPERIMENTAL.

Este módulo NO toca los picks de LaLiga, Premier ni Bundesliga, que siguen con el
modelo normal (Poisson + forma) del descargador.
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import date, datetime, timedelta

import numpy as np
from sklearn.linear_model import LogisticRegression

from analisis.dixon_coles import DixonColes
from motor.datos import PartidoJugado

# Ajustes fijados en la validación (no cambiar sin volver a validar)
XI_DC = 0.0003          # Dixon-Coles: cuánto pesan menos los partidos antiguos
K_ELO = 3.0             # Elo: cuánto se mueve el rating en cada partido
CUOTA_MIN = 1.70
CUOTA_MAX = 2.20
VALOR_MIN = 0.08        # solo apuestas con al menos un 8 % de valor
VALOR_MAX = 0.25        # por encima de esto casi seguro es un error de datos
MAX_PICKS = 3           # como mucho 3 picks por jornada
LIGA = "Serie A"

MERCADOS = ("1", "X", "2")  # el experimento que valida este modelo usa solo 1/X/2

# --- Equipos de la Serie A: del nombre de OddsPapi/app al de football-data ---
# Palabras clave en orden: las más específicas primero (p. ej. "inter" antes que "milan",
# para que "Inter Milano" no se confunda con "Milan").
EQUIPOS_SERIE_A = [
    ("Inter", ["inter", "internazionale"]),
    ("Milan", ["milan"]),
    ("Napoli", ["napoli"]),
    ("Roma", ["roma"]),
    ("Juventus", ["juventus", "juve"]),
    ("Lazio", ["lazio"]),
    ("Atalanta", ["atalanta"]),
    ("Fiorentina", ["fiorentina"]),
    ("Bologna", ["bologna"]),
    ("Torino", ["torino"]),
    ("Udinese", ["udinese"]),
    ("Genoa", ["genoa"]),
    ("Cagliari", ["cagliari"]),
    ("Lecce", ["lecce"]),
    ("Verona", ["verona", "hellas"]),
    ("Empoli", ["empoli"]),
    ("Monza", ["monza"]),
    ("Parma", ["parma"]),
    ("Como", ["como"]),
    ("Venezia", ["venezia"]),
    ("Cremonese", ["cremonese"]),
    ("Pisa", ["pisa"]),
    ("Sassuolo", ["sassuolo"]),
    ("Salernitana", ["salernitana"]),
    ("Sampdoria", ["sampdoria"]),
    ("Spezia", ["spezia"]),
    ("Frosinone", ["frosinone"]),
]


def _normalizar(nombre: str) -> str:
    import unicodedata
    n = unicodedata.normalize("NFKD", nombre.lower())
    return "".join(c for c in n if not unicodedata.combining(c))


def nombre_fd(nombre_oddspapi: str) -> str | None:
    """Nombre de football-data de un equipo de la Serie A (o None si no se reconoce)."""
    n = _normalizar(nombre_oddspapi)
    for fd, claves in EQUIPOS_SERIE_A:
        if any(c in n for c in claves):
            return fd
    return None




class Elo:
    """Rating Elo sencillo (el mismo que se usó en la validación)."""

    def __init__(self, k=K_ELO, ventaja=60.0, inicial=1500.0):
        self.k, self.ventaja, self.inicial = k, ventaja, inicial
        self.r: dict[str, float] = {}

    def rating(self, equipo: str) -> float:
        if equipo not in self.r:
            # un equipo nuevo (ascendido) empieza en el cuartil bajo de la liga
            self.r[equipo] = float(np.percentile(list(self.r.values()), 25)) if len(self.r) >= 10 else self.inicial
        return self.r[equipo]

    def diferencia(self, local: str, visitante: str) -> float:
        return self.rating(local) + self.ventaja - self.rating(visitante)

    def actualizar(self, p: PartidoJugado) -> None:
        d = self.diferencia(p.local, p.visitante)
        esperado = 1 / (1 + 10 ** (-d / 400))
        real = 1.0 if p.goles_l > p.goles_v else 0.5 if p.goles_l == p.goles_v else 0.0
        dif = abs(p.goles_l - p.goles_v)
        mult = 1.0 if dif <= 1 else 1.5 if dif == 2 else (11 + dif) / 8
        cambio = self.k * mult * (real - esperado)
        self.r[p.local] += cambio
        self.r[p.visitante] -= cambio


def _a_fecha(f) -> date:
    """Acepta una fecha o un texto ISO ('2027-01-12T19:00:00.000Z')."""
    if isinstance(f, date):
        return f
    return datetime.fromisoformat(str(f).replace("Z", "+00:00")).date()


def jornada(f) -> date:
    """Martes de la semana del partido (las jornadas van de martes a lunes)."""
    d = _a_fecha(f)
    return d - timedelta(days=(d.weekday() - 1) % 7)


@dataclass
class Fila:
    fecha: date
    local: str
    visitante: str
    elo: float
    lh: float          # goles esperados del local (Dixon-Coles)
    la: float          # goles esperados del visitante
    res: str | None = None   # "1" / "X" / "2" (solo en partidos jugados)
    mas25: int | None = None


def _x(fila: Fila) -> list[float]:
    """Las tres entradas de la regresión: Elo y los goles esperados (en logaritmo)."""
    return [fila.elo / 100, math.log(fila.lh), math.log(fila.la)]


def features_historicas(jugados: list[PartidoJugado]) -> list[Fila]:
    """Para cada partido jugado, su Elo y sus goles esperados CALCULADOS SOLO CON EL PASADO."""
    jugados = sorted(jugados, key=lambda p: p.fecha)
    elo = Elo()
    por_dia: dict[date, list[PartidoJugado]] = {}
    for p in jugados:
        por_dia.setdefault(p.fecha, []).append(p)
    elo_dif: dict[tuple, float] = {}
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
        ))
    return filas


class ModeloComb:
    """La regresión logística entrenada (1X2 y más/menos 2,5 goles)."""

    def __init__(self, filas_entreno: list[Fila]):
        x = np.array([_x(f) for f in filas_entreno])
        self._res = LogisticRegression(C=10.0, max_iter=2000).fit(x, [f.res for f in filas_entreno])

    def probabilidades(self, fila: Fila) -> dict[str, float]:
        p1x2 = dict(zip(self._res.classes_, self._res.predict_proba(np.array([_x(fila)]))[0]))
        return {"1": float(p1x2.get("1", 0.0)), "X": float(p1x2.get("X", 0.0)), "2": float(p1x2.get("2", 0.0))}


def elegir_picks(partidos: list[dict]) -> list[dict]:
    """Los MAX_PICKS picks de más probabilidad por jornada.

    Cada partido es un dict con: fecha, local, visitante, probs (dict mercado->prob)
    y cuotas (dict mercado->cuota, la mejor cuota de cada mercado).
    """
    por_jornada: dict[date, list[dict]] = {}
    for p in partidos:
        por_jornada.setdefault(jornada(p["fecha"]), []).append(p)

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
                             "local_app": p.get("local_app", p["local"]), "visitante_app": p.get("visitante_app", p["visitante"]),
                             "mercado": mercado, "cuota": cuota, "casa": p.get("casas", {}).get(mercado),
                             "probabilidad": prob, "valor": valor}
            if mejor:
                candidatos.append(mejor)
        candidatos.sort(key=lambda c: -c["probabilidad"])
        picks += candidatos[:MAX_PICKS]
    return picks


def picks_serie_a(jugados: list[PartidoJugado], proximos: list[dict], hoy: date) -> list[dict]:
    """Picks experimentales de la Serie A para los partidos de `proximos`.

    `jugados`: partidos de la Serie A ya jugados (historial para entrenar).
    `proximos`: lista de dicts con fecha, local, visitante y cuotas (mercado->mejor cuota).
    Devuelve la lista de picks (vacía si no hay datos suficientes).
    """
    historicas = features_historicas([p for p in jugados if p.fecha < hoy])
    if len(historicas) < 200:
        return []
    modelo = ModeloComb(historicas)

    # Elo y Dixon-Coles al día de hoy, para prever los próximos partidos
    elo = Elo()
    for p in sorted((p for p in jugados if p.fecha < hoy), key=lambda p: p.fecha):
        elo.actualizar(p)
    dc = DixonColes(xi=XI_DC)
    dc.ajustar(jugados, jornada(hoy))
    if not dc.listo:
        return []

    con_probs = []
    for p in proximos:
        if not dc.conoce(p["local"]) or not dc.conoce(p["visitante"]):
            continue
        _, lh, la = dc.matriz(p["local"], p["visitante"])
        fila = Fila(fecha=p["fecha"], local=p["local"], visitante=p["visitante"],
                    elo=elo.diferencia(p["local"], p["visitante"]), lh=lh, la=la)
        con_probs.append({**p, "probs": modelo.probabilidades(fila)})
    return elegir_picks(con_probs)
