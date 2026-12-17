import warnings
warnings.filterwarnings("ignore")
import numpy as np
import pandas as pd
from evaluar import por_temporada, VALIDACION, PRUEBA, XIS, KS

from evaluar import AQUI, SUFIJO
d = pd.read_pickle(AQUI / f"predicciones{SUFIJO}.pkl").reset_index(drop=True)
EPS = 1e-12


def logloss_1x2(d, pref):
    p = np.where(d.res == "1", d[f"{pref}_1"], np.where(d.res == "X", d[f"{pref}_X"], d[f"{pref}_2"]))
    return -np.log(np.clip(p.astype(float), EPS, 1))


def logloss_ou(d, pref):
    p = np.where(d.mas25 == 1, d[f"{pref}_mas"], 1 - d[f"{pref}_mas"])
    return -np.log(np.clip(p.astype(float), EPS, 1))


def brier_1x2(d, pref):
    s = 0
    for r in ["1", "X", "2"]:
        s = s + (d[f"{pref}_{r}"] - (d.res == r)) ** 2
    return s


def modelos_entrenados(d, k, xi):
    """Elo -> 1X2 y la regresión logística combinada (Elo + Dixon-Coles), ajustados temporada a temporada."""
    d = d.copy()
    d["elo"] = d[f"elo_dif_{k}"] / 100
    d["dlh"], d["dla"] = np.log(d[f"dc{xi}_lh"]), np.log(d[f"dc{xi}_la"])
    d["dtot"], d["atot"] = np.log(d[f"dc{xi}_lh"] + d[f"dc{xi}_la"]), np.log(d.act_lh + d.act_la)
    d = pd.concat([d, por_temporada(d, ["elo"], "elo")], axis=1)
    d = pd.concat([d, por_temporada(d, ["elo", "dlh", "dla"], "comb")], axis=1)
    d = pd.concat([d, por_temporada(d, ["dtot", "atot"], "comb", multinomial=False)], axis=1)
    return d


if __name__ == "__main__":
    v = d[d.temporada.isin(VALIDACION)]
    print("=== VALIDACIÓN 2023/24 (elección de parámetros) ===")
    mejor_xi = min(XIS, key=lambda xi: logloss_1x2(v, f"dc{xi}").mean())
    for xi in XIS:
        print(f"Dixon-Coles xi={xi}: log-loss 1X2 {logloss_1x2(v, f'dc{xi}').mean():.4f} | O/U {logloss_ou(v, f'dc{xi}').mean():.4f}")
    resultados_k = {}
    for k in KS:
        vv = modelos_entrenados(d, k, mejor_xi)
        vv = vv[vv.temporada.isin(VALIDACION)]
        resultados_k[k] = logloss_1x2(vv, "elo").mean()
        print(f"Elo K={k:g}: log-loss 1X2 {resultados_k[k]:.4f} | Combinado 1X2 {logloss_1x2(vv, 'comb').mean():.4f} | Combinado O/U {logloss_ou(vv, 'comb').mean():.4f}")
    print(f"Actual: log-loss 1X2 {logloss_1x2(v, 'act').mean():.4f} | O/U {logloss_ou(v, 'act').mean():.4f}")
    print(f"Mercado bet365: 1X2 {logloss_1x2(v, 'b365').mean():.4f} | O/U {logloss_ou(v, 'b365').mean():.4f}")
    print(f"\nElegidos: Dixon-Coles xi={mejor_xi} · Elo K={min(resultados_k, key=resultados_k.get):g}")
