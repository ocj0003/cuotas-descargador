"""Dixon-Coles (1997) para producción.

Es el mismo modelo que se validó en la Fase 1b (validacion/modelos_nuevos.py)
con los parámetros elegidos allí. Una prueba (tests/test_analisis.py) comprueba
que da exactamente lo mismo que la versión de la validación.
"""
import math
from dataclasses import dataclass
from datetime import date

import numpy as np
from scipy.optimize import minimize

# Parámetros elegidos en la validación (temporada 2023/24) y probados en 2024/25 a 2026/27
XI = 0.0003          # cuánto pesan menos los partidos antiguos (por día)
RIDGE = 1.0          # freno para que ningún equipo tenga una fuerza exagerada
DIAS = 550           # se usan los partidos de los últimos 550 días
MIN_PARTIDOS = 100   # con menos partidos no se predice
MAX_GOLES = 10
VERSION = "dc-v1"


@dataclass(frozen=True)
class Prediccion:
    prob_local: float        # 0-1
    prob_empate: float
    prob_visitante: float
    goles_local: float       # goles esperados
    goles_visitante: float
    mas_2_5: float
    ambos_marcan: float
    marcadores: list         # [(goles_local, goles_visitante, prob), ...] los más probables


class DixonColes:
    def __init__(self, xi=XI, ridge=RIDGE, dias=DIAS):
        self.xi, self.ridge, self.dias = xi, ridge, dias
        self.listo = False
        self.partidos_usados = 0

    def ajustar(self, partidos, hasta: date):
        """Ajusta con los partidos jugados ANTES de `hasta` (nunca con los posteriores)."""
        hist = [p for p in partidos if p.fecha < hasta and (hasta - p.fecha).days <= self.dias]
        self.partidos_usados = len(hist)
        self.listo = len(hist) >= MIN_PARTIDOS
        if not self.listo:
            return self
        equipos = sorted({p.local for p in hist} | {p.visitante for p in hist})
        self.idx = {e: i for i, e in enumerate(equipos)}
        n = len(equipos)
        h = np.array([self.idx[p.local] for p in hist])
        a = np.array([self.idx[p.visitante] for p in hist])
        x = np.array([p.goles_l for p in hist])
        y = np.array([p.goles_v for p in hist])
        w = np.exp(-self.xi * np.array([(hasta - p.fecha).days for p in hist], dtype=float))
        k00, k01, k10, k11 = (x == 0) & (y == 0), (x == 0) & (y == 1), (x == 1) & (y == 0), (x == 1) & (y == 1)

        def f(theta):
            att, de, home, rho = theta[:n], theta[n:2 * n], theta[2 * n], theta[2 * n + 1]
            lam = np.exp(home + att[h] + de[a])   # goles esperados del local
            mu = np.exp(att[a] + de[h])           # goles esperados del visitante
            tau = np.ones_like(lam)
            tau = np.where(k00, 1 - lam * mu * rho, tau)
            tau = np.where(k01, 1 + lam * rho, tau)
            tau = np.where(k10, 1 + mu * rho, tau)
            tau = np.where(k11, 1 - rho, tau)
            tau = np.maximum(tau, 1e-10)
            ll = w * (np.log(tau) + x * np.log(lam) - lam + y * np.log(mu) - mu)
            dl = np.where(k00, -mu * rho / tau, np.where(k01, rho / tau, 0.0))
            dm = np.where(k00, -lam * rho / tau, np.where(k10, rho / tau, 0.0))
            dr = np.where(k00, -lam * mu / tau, np.where(k01, lam / tau, np.where(k10, mu / tau,
                          np.where(k11, -1 / tau, 0.0))))
            g_lam = w * (x - lam + dl * lam)
            g_mu = w * (y - mu + dm * mu)
            g = np.zeros_like(theta)
            np.add.at(g, h, g_lam)
            np.add.at(g, n + a, g_lam)
            np.add.at(g, a, g_mu)
            np.add.at(g, n + h, g_mu)
            g[2 * n] = g_lam.sum()
            g[2 * n + 1] = (w * dr).sum()
            pen = self.ridge * (np.sum(att ** 2) + np.sum(de ** 2))
            g[:2 * n] -= 2 * self.ridge * theta[:2 * n]
            return -(ll.sum() - pen), -g

        theta0 = np.zeros(2 * n + 2)
        theta0[2 * n] = 0.25
        cotas = [(None, None)] * (2 * n + 1) + [(-0.3, 0.3)]
        r = minimize(f, theta0, jac=True, method="L-BFGS-B", bounds=cotas)
        self.theta, self.n = r.x, n
        return self

    def conoce(self, equipo) -> bool:
        return self.listo and equipo in self.idx

    def fuerza(self, equipo):
        """(ataque, defensa) como multiplicadores: 1 = media. Defensa > 1 = encaja más."""
        if not self.conoce(equipo):
            return None
        i = self.idx[equipo]
        return math.exp(self.theta[i]), math.exp(self.theta[self.n + i])

    def matriz(self, local, visitante):
        """Probabilidad de cada resultado exacto (goles local x goles visitante)."""
        n, t = self.n, self.theta
        att, de, home, rho = t[:n], t[n:2 * n], t[2 * n], t[2 * n + 1]
        ai, di = (att[self.idx[local]], de[self.idx[local]]) if local in self.idx else (0.0, 0.0)
        aj, dj = (att[self.idx[visitante]], de[self.idx[visitante]]) if visitante in self.idx else (0.0, 0.0)
        lam, mu = math.exp(home + ai + dj), math.exp(aj + di)
        k = np.arange(MAX_GOLES + 1)
        px = np.exp(-lam) * lam ** k / np.array([math.factorial(i) for i in k])
        py = np.exp(-mu) * mu ** k / np.array([math.factorial(i) for i in k])
        m = np.outer(px, py)
        m[0, 0] *= 1 - lam * mu * rho
        m[0, 1] *= 1 + lam * rho
        m[1, 0] *= 1 + mu * rho
        m[1, 1] *= 1 - rho
        return m / m.sum(), lam, mu

    def predecir(self, local, visitante, marcadores=3) -> Prediccion:
        m, lam, mu = self.matriz(local, visitante)
        i, j = np.indices(m.shape)
        orden = np.argsort(-m, axis=None, kind="stable")[:marcadores]
        top = [(int(a), int(b), float(m[a, b])) for a, b in (np.unravel_index(o, m.shape) for o in orden)]
        return Prediccion(
            prob_local=float(m[i > j].sum()), prob_empate=float(m[i == j].sum()), prob_visitante=float(m[i < j].sum()),
            goles_local=lam, goles_visitante=mu,
            mas_2_5=float(m[i + j > 2].sum()), ambos_marcan=float(m[(i > 0) & (j > 0)].sum()),
            marcadores=top,
        )
