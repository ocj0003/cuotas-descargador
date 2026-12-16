"""Modelos candidatos de la Fase 1b: Dixon-Coles y Elo.

Ninguno usa información posterior al partido que predice.
"""
import math
from datetime import date

import numpy as np
from scipy.optimize import minimize

MAX_GOLES = 10


# ---------------------------------------------------------------------
#  Dixon-Coles (1997): Poisson con ataque/defensa por equipo, ventaja de
#  campo, corrección de resultados cortos (rho) y pesos que caen con el tiempo.
# ---------------------------------------------------------------------

class DixonColes:
    def __init__(self, xi=0.002, ridge=1.0, dias=550):
        self.xi, self.ridge, self.dias = xi, ridge, dias

    def ajustar(self, partidos, hasta: date):
        hist = [p for p in partidos if p.fecha < hasta and (hasta - p.fecha).days <= self.dias]
        self.listo = len(hist) >= 100  # igual que el modelo actual: sin 100 partidos no se predice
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
            # derivadas de log(tau) respecto a lam, mu y rho
            dl = np.where(k00, -mu * rho / tau, np.where(k01, rho / tau, 0.0))
            dm = np.where(k00, -lam * rho / tau, np.where(k10, rho / tau, 0.0))
            dr = np.where(k00, -lam * mu / tau, np.where(k01, lam / tau, np.where(k10, mu / tau,
                          np.where(k11, -1 / tau, 0.0))))
            g_lam = w * (x - lam + dl * lam)  # d ll / d log(lam)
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

    def matriz(self, local, visitante):
        """Probabilidad de cada resultado exacto (goles local x goles visitante)."""
        n, t = self.n, self.theta
        att, de, home, rho = t[:n], t[n:2 * n], t[2 * n], t[2 * n + 1]
        # equipo sin historial (recién ascendido sin partidos): fuerza media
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


def probabilidades_matriz(m):
    i, j = np.indices(m.shape)
    return {
        "1": m[i > j].sum(), "X": m[i == j].sum(), "2": m[i < j].sum(),
        "Mas 2,5": m[i + j > 2].sum(),
    }


# ---------------------------------------------------------------------
#  Elo con ventaja de campo y multiplicador por diferencia de goles
# ---------------------------------------------------------------------

class Elo:
    def __init__(self, k=20.0, ventaja=60.0, inicial=1500.0):
        self.k, self.ventaja, self.inicial = k, ventaja, inicial
        self.r = {}

    def rating(self, equipo):
        if equipo not in self.r:
            # un equipo nuevo (ascendido) empieza en el cuartil bajo de la liga
            self.r[equipo] = float(np.percentile(list(self.r.values()), 25)) if len(self.r) >= 10 else self.inicial
        return self.r[equipo]

    def diferencia(self, local, visitante):
        return self.rating(local) + self.ventaja - self.rating(visitante)

    def actualizar(self, p):
        d = self.diferencia(p.local, p.visitante)
        esperado = 1 / (1 + 10 ** (-d / 400))
        real = 1.0 if p.goles_l > p.goles_v else 0.5 if p.goles_l == p.goles_v else 0.0
        dif = abs(p.goles_l - p.goles_v)
        mult = 1.0 if dif <= 1 else 1.5 if dif == 2 else (11 + dif) / 8
        cambio = self.k * mult * (real - esperado)
        self.r[p.local] += cambio
        self.r[p.visitante] -= cambio
