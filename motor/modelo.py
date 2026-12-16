"""Modelo estadístico: lo que se espera de cada equipo y la probabilidad de cada apuesta.

1. Para cada estadística (goles, córners, tarjetas, tiros, paradas) calcula lo que hace
   cada equipo en casa / fuera, dando más peso a los partidos recientes.
2. Con esas medias calcula probabilidades con Poisson (o binomial negativa para
   córners y tarjetas, que varían más).
"""
import math
from dataclasses import dataclass
from datetime import date
from enum import Enum

from . import config
from .datos import PartidoJugado
from .numeros import suma


class Estadistica(Enum):
    Goles = "goles"
    Corners = "córners"
    Amarillas = "tarjetas amarillas"
    Tiros = "tiros"
    Paradas = "paradas"

    @property
    def nombre(self) -> str:
        return self.value

    def valores(self, p: PartidoJugado, conversion: float, mezclar_goles: bool):
        """Valor (local, visitante) de la estadística en un partido jugado."""
        if self is Estadistica.Goles:
            if mezclar_goles:
                w = config.PESO_TIROS
                return ((1.0 - w) * p.goles_l + w * conversion * p.tiros_puerta_l,
                        (1.0 - w) * p.goles_v + w * conversion * p.tiros_puerta_v)
            return (p.goles_l, p.goles_v)
        if self is Estadistica.Corners:
            return (p.corners_l, p.corners_v)
        if self is Estadistica.Amarillas:
            return (p.amarillas_l, p.amarillas_v)
        if self is Estadistica.Tiros:
            return (p.tiros_l, p.tiros_v)
        # Paradas del portero local = tiros a puerta del visitante que no fueron gol
        return (max(p.tiros_puerta_v - p.goles_v, 0.0), max(p.tiros_puerta_l - p.goles_l, 0.0))

    @property
    def usa_binomial_negativa(self) -> bool:
        return self in (Estadistica.Corners, Estadistica.Amarillas)

    @property
    def valor_minimo(self) -> float:
        """Valor mínimo exigido. En tiros el modelo es algo optimista, pedimos más."""
        return 0.06 if self is Estadistica.Tiros else 0.03


ESTADISTICAS = [Estadistica.Goles, Estadistica.Corners, Estadistica.Amarillas, Estadistica.Tiros, Estadistica.Paradas]


# ---------------------------------------------------------------------
#  Probabilidades
# ---------------------------------------------------------------------

def distribucion(media: float, disp: float, binomial_negativa: bool, maximo: int) -> list[float]:
    """Probabilidad de que salgan exactamente 0, 1, 2... (hasta `maximo`)."""
    p = [0.0] * (maximo + 1)
    if media <= 0.0:
        p[0] = 1.0
        return p
    if not binomial_negativa or disp <= 1.0001:
        p[0] = math.exp(-media)  # Poisson
        for k in range(1, maximo + 1):
            p[k] = p[k - 1] * media / k
    else:
        # Binomial negativa con la misma media y varianza = disp * media
        q = 1.0 / disp
        r = media * q / (1.0 - q)
        p[0] = q ** r
        for k in range(1, maximo + 1):
            p[k] = p[k - 1] * (k - 1.0 + r) / k * (1.0 - q)
    return p


def prob_mas_de(media: float, disp: float, binomial_negativa: bool, linea: float) -> float:
    """Probabilidad de que la estadística sea MAYOR que la línea (ej. más de 9,5)."""
    dist = distribucion(media, disp, binomial_negativa, 80)
    k = math.floor(linea)
    return 1.0 - suma(dist[: k + 1])


# ---------------------------------------------------------------------
#  Previsión de un partido
# ---------------------------------------------------------------------

@dataclass
class Prevision:
    medias: dict        # nombre estadística -> (esperado local, esperado visitante)
    dispersion: dict    # nombre estadística -> (dispersión del total, dispersión por equipo)

    def media(self, est: Estadistica):
        return self.medias.get(est.name)

    def probabilidad(self, apuesta):
        """Probabilidad de que salga una apuesta (None si no se puede calcular)."""
        from .apuestas import MasMenos, Resultado, DobleOportunidad, AmbosMarcan, Alcance

        if isinstance(apuesta, MasMenos):
            if apuesta.est.name not in self.medias or apuesta.est.name not in self.dispersion:
                return None
            ml, mv = self.medias[apuesta.est.name]
            disp_total, disp_equipo = self.dispersion[apuesta.est.name]
            bn = apuesta.est.usa_binomial_negativa
            if apuesta.alcance is Alcance.Total:
                p = prob_mas_de(ml + mv, disp_total, bn, apuesta.linea)
            elif apuesta.alcance is Alcance.Local:
                p = prob_mas_de(ml, disp_equipo, bn, apuesta.linea)
            else:
                p = prob_mas_de(mv, disp_equipo, bn, apuesta.linea)
            return p if apuesta.mas else 1.0 - p

        # Resultado, doble oportunidad y ambos marcan salen de los goles
        if "Goles" not in self.medias:
            return None
        ml, mv = self.medias["Goles"]
        gl = distribucion(ml, 1.0, False, 12)
        gv = distribucion(mv, 1.0, False, 12)
        p1 = px = p2 = ambos = 0.0
        for i, a in enumerate(gl):
            for j, b in enumerate(gv):
                p = a * b
                if i > j:
                    p1 += p
                elif i == j:
                    px += p
                else:
                    p2 += p
                if i > 0 and j > 0:
                    ambos += p
        if isinstance(apuesta, Resultado):
            return {"1": p1, "X": px}.get(apuesta.r, p2)
        if isinstance(apuesta, DobleOportunidad):
            return {"1X": p1 + px, "12": p1 + p2}.get(apuesta.d, px + p2)
        if isinstance(apuesta, AmbosMarcan):
            return ambos if apuesta.si else 1.0 - ambos
        return None


def prever(historial: list[PartidoJugado], local: str, visitante: str, fecha: date):
    """Previsión de un partido usando solo partidos jugados ANTES de `fecha`."""
    hist = [p for p in historial if p.fecha < fecha and (fecha - p.fecha).days <= config.DIAS_HISTORIAL]
    if len(hist) < config.MINIMO_PARTIDOS:
        return None

    # Cuántos goles salen por cada tiro a puerta en la liga
    goles = suma(p.goles_l + p.goles_v for p in hist)
    tiros_puerta = suma(p.tiros_puerta_l + p.tiros_puerta_v for p in hist)
    conversion = goles / tiros_puerta if tiros_puerta > 0.0 else 0.3

    # Peso de cada partido: los recientes cuentan más
    pesos = [0.5 ** ((fecha - p.fecha).days / config.VIDA_MEDIA_DIAS) for p in hist]
    suma_pesos = suma(pesos)

    medias, dispersion = {}, {}
    for est in ESTADISTICAS:
        valores = [est.valores(p, conversion, True) for p in hist]

        # Media de la liga en casa y fuera
        media_casa = suma(v[0] * w for v, w in zip(valores, pesos)) / suma_pesos
        media_fuera = suma(v[1] * w for v, w in zip(valores, pesos)) / suma_pesos
        if media_casa <= 0.0 or media_fuera <= 0.0:
            continue

        def media_equipo(es_suyo, lado, media_liga):
            # Media del equipo mezclada con la de la liga ("partidos fantasma")
            total = config.PESO_PREVIO * media_liga
            total_pesos = config.PESO_PREVIO
            for p, v, w in zip(hist, valores, pesos):
                if es_suyo(p):
                    total += v[lado] * w
                    total_pesos += w
            return total / total_pesos

        en_casa = lambda p: p.local == local
        fuera = lambda p: p.visitante == visitante

        # Lo que hace el local EN CASA y lo que concede el visitante FUERA (y al revés)
        ataque_local = media_equipo(en_casa, 0, media_casa) / media_casa
        concede_local = media_equipo(en_casa, 1, media_fuera) / media_fuera
        ataque_visit = media_equipo(fuera, 1, media_fuera) / media_fuera
        concede_visit = media_equipo(fuera, 0, media_casa) / media_casa

        medias[est.name] = (media_casa * ataque_local * concede_visit,
                            media_fuera * ataque_visit * concede_local)

        # Dispersión (varianza / media) con los valores reales, sin mezclar
        reales = [est.valores(p, conversion, False) for p in hist]

        def disp(datos):
            n = float(len(datos))
            m = suma(datos) / n
            var = suma((x - m) * (x - m) for x in datos) / (n - 1.0)
            return max(var / m, 1.0) if m > 0.0 else 1.0

        total = disp([v[0] + v[1] for v in reales])
        equipo = (disp([v[0] for v in reales]) + disp([v[1] for v in reales])) / 2.0
        dispersion[est.name] = (total, equipo)

    return Prevision(medias, dispersion)
