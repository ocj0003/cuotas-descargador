"""Prueba final de la Fase 1b con los parámetros fijados en validación."""
import json
import warnings
warnings.filterwarnings("ignore")
import numpy as np
import pandas as pd
from analisis import d, logloss_1x2, logloss_ou, brier_1x2
from evaluar import por_temporada, PRUEBA

XI, K = 0.0003, 3.0
CUOTA_MIN, CUOTA_MAX, VALOR_MIN, VALOR_MAX, MAX_PICKS = 1.55, 1.90, 0.03, 0.25, 3
rng = np.random.default_rng(2026)

d = d.copy()
d["elo"] = d[f"elo_dif_{K}"] / 100
d["dlh"], d["dla"] = np.log(d[f"dc{XI}_lh"]), np.log(d[f"dc{XI}_la"])
d["dtot"], d["atot"] = np.log(d[f"dc{XI}_lh"] + d[f"dc{XI}_la"]), np.log(d.act_lh + d.act_la)
d = pd.concat([d, por_temporada(d, ["elo"], "elo"), por_temporada(d, ["elo", "dlh", "dla"], "comb"),
               por_temporada(d, ["dtot", "atot"], "comb", multinomial=False)], axis=1)
for r in ["1", "X", "2", "mas"]:
    d[f"dc_{r}"] = d[f"dc{XI}_{r}"]
t = d[d.temporada.isin(PRUEBA)].copy()

MODELOS = {"act": "Actual (Poisson + forma)", "dc": "Dixon-Coles", "elo": "Elo",
           "comb": "Regresión logística (Elo + DC)", "b365": "Mercado: bet365", "pin": "Mercado: Pinnacle cierre"}
TIENE_OU = {"act", "dc", "comb", "b365", "pin"}


def ece(p, y, bins=10):
    """Error de calibración: diferencia media entre lo que dice el modelo y lo que pasa."""
    p, y = np.asarray(p, float), np.asarray(y, float)
    idx = np.minimum((p * bins).astype(int), bins - 1)
    return sum(abs(p[idx == b].mean() - y[idx == b].mean()) * (idx == b).sum() for b in range(bins) if (idx == b).any()) / len(p)


def calib_1x2(df, m):
    p = np.concatenate([df[f"{m}_{r}"].values for r in ["1", "X", "2"]])
    y = np.concatenate([(df.res == r).values for r in ["1", "X", "2"]])
    return p, y


def bootstrap_dif(a, b, n=4000):
    """Intervalo del 95 % de la diferencia media (a - b), remuestreando partidos."""
    a, b = np.asarray(a), np.asarray(b)
    idx = rng.integers(0, len(a), (n, len(a)))
    difs = (a[idx] - b[idx]).mean(axis=1)
    return (a - b).mean(), np.percentile(difs, 2.5), np.percentile(difs, 97.5)


# ---------------------------------------------------------------------
#  1. Precisión de las probabilidades
# ---------------------------------------------------------------------
res = {"precision": [], "diferencias": [], "picks": [], "calibracion": {}, "por_temporada": []}
base = t
for m, nombre in MODELOS.items():
    sub = t.dropna(subset=[f"{m}_1"])
    fila = {"modelo": nombre, "partidos": len(sub),
            "logloss_1x2": logloss_1x2(sub, m).mean(), "brier_1x2": brier_1x2(sub, m).mean(),
            "ece_1x2": ece(*calib_1x2(sub, m))}
    if m in TIENE_OU:
        so = t.dropna(subset=[f"{m}_mas"])
        fila.update({"partidos_ou": len(so), "logloss_ou": logloss_ou(so, m).mean(),
                     "ece_ou": ece(so[f"{m}_mas"], so.mas25)})
    res["precision"].append(fila)
    for temp in PRUEBA:
        st = sub[sub.temporada == temp]
        if len(st):
            res["por_temporada"].append({"modelo": nombre, "temporada": temp,
                                         "logloss_1x2": logloss_1x2(st, m).mean()})

# Diferencia con el modelo actual (negativo = mejor que el actual), en los mismos partidos
for m in ["dc", "elo", "comb"]:
    a, l, h = bootstrap_dif(logloss_1x2(t, m), logloss_1x2(t, "act"))
    res["diferencias"].append({"modelo": MODELOS[m], "mercado": "1X2", "dif": a, "ic_bajo": l, "ic_alto": h})
    if m in TIENE_OU:
        a, l, h = bootstrap_dif(logloss_ou(t, m), logloss_ou(t, "act"))
        res["diferencias"].append({"modelo": MODELOS[m], "mercado": "Más/menos 2,5", "dif": a, "ic_bajo": l, "ic_alto": h})

# Curvas de calibración (para el gráfico)
for m in ["act", "dc", "elo", "b365"]:
    p, y = calib_1x2(t, m)
    bins = np.linspace(0, 1, 11)
    idx = np.minimum((p * 10).astype(int), 9)
    res["calibracion"][MODELOS[m]] = [(float(p[idx == b].mean()), float(y[idx == b].mean()), int((idx == b).sum()))
                                      for b in range(10) if (idx == b).sum() >= 15]

# ---------------------------------------------------------------------
#  2. Picks con las mismas reglas que la app (cuotas de bet365 antes del partido)
# ---------------------------------------------------------------------
MERCADOS = [("1", "b365_c1", lambda r: r.res == "1"), ("X", "b365_cX", lambda r: r.res == "X"),
            ("2", "b365_c2", lambda r: r.res == "2"), ("Más 2,5", "b365_cmas", lambda r: r.mas25 == 1),
            ("Menos 2,5", "b365_cmenos", lambda r: r.mas25 == 0)]


def probabilidad(r, m, mercado):
    if mercado in ("1", "X", "2"):
        return getattr(r, f"{m}_{mercado}")
    if m not in TIENE_OU:
        return None
    p = getattr(r, f"{m}_mas")
    return p if mercado == "Más 2,5" else 1 - p


def simular(m):
    picks = []
    for _, g in t.groupby("jornada"):
        candidatos = []
        for r in g.itertuples():
            mejor = None
            for mercado, col, gana in MERCADOS:
                c = getattr(r, col)
                if c is None or pd.isna(c) or not (CUOTA_MIN <= c <= CUOTA_MAX):
                    continue
                p = probabilidad(r, m, mercado)
                if p is None or pd.isna(p):
                    continue
                v = p * c - 1
                if VALOR_MIN <= v <= VALOR_MAX and (mejor is None or v > mejor["valor"]):
                    mejor = {"temporada": r.temporada, "partido": f"{r.local}-{r.visitante}", "mercado": mercado,
                             "cuota": c, "prob": p, "valor": v, "acierto": bool(gana(r))}
            if mejor:
                candidatos.append(mejor)
        candidatos.sort(key=lambda c: -c["prob"])
        picks += candidatos[:MAX_PICKS]
    return pd.DataFrame(picks)


for m in ["act", "dc", "elo", "comb"]:
    p = simular(m)
    ben = np.where(p.acierto, p.cuota - 1, -1.0)
    idx = rng.integers(0, len(ben), (4000, len(ben)))
    roi_b = ben[idx].mean(axis=1) * 100
    res["picks"].append({"modelo": MODELOS[m], "picks": len(p), "acierto": p.acierto.mean() * 100,
                         "prob_media": p.prob.mean() * 100, "cuota_media": p.cuota.mean(),
                         "beneficio": ben.sum(), "roi": ben.mean() * 100,
                         "roi_ic": [float(np.percentile(roi_b, 2.5)), float(np.percentile(roi_b, 97.5))],
                         "por_mercado": p.groupby("mercado").apply(lambda g: {"picks": len(g), "acierto": round(g.acierto.mean() * 100, 1), "beneficio": round(float(np.where(g.acierto, g.cuota - 1, -1).sum()), 2)}).to_dict()})

# Referencia: apostar a TODO lo que esté entre 1,55 y 1,90, sin modelo
todo = []
for r in t.itertuples():
    for mercado, col, gana in MERCADOS:
        c = getattr(r, col)
        if c is not None and not pd.isna(c) and CUOTA_MIN <= c <= CUOTA_MAX:
            todo.append(c - 1 if gana(r) else -1.0)
res["sin_modelo"] = {"apuestas": len(todo), "roi": float(np.mean(todo) * 100)}

from evaluar import AQUI, LIGA, SUFIJO
res["liga"] = LIGA
json.dump(res, open(AQUI / f"resultados{SUFIJO}.json", "w"), ensure_ascii=False, indent=1, default=float)
pd.set_option("display.width", 200)
print(pd.DataFrame(res["precision"]).round(4).to_string(index=False))
print()
print(pd.DataFrame(res["diferencias"]).round(4).to_string(index=False))
print()
for x in res["picks"]:
    print(f'{x["modelo"]:32} picks {x["picks"]:3d}  acierto {x["acierto"]:.1f}%  prob media {x["prob_media"]:.1f}%  beneficio {x["beneficio"]:+.2f}u  ROI {x["roi"]:+.1f}% (IC95 {x["roi_ic"][0]:+.1f} a {x["roi_ic"][1]:+.1f})')
    print("      ", x["por_mercado"])
print("Sin modelo:", res["sin_modelo"])
print()
print(pd.DataFrame(res["por_temporada"]).pivot(index="modelo", columns="temporada", values="logloss_1x2").round(4))
