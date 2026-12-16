import json
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

from pathlib import Path
AQUI = Path(__file__).parent
SALIDA = AQUI.parent / "informes" / "fase1b"
r = json.load(open(AQUI / "resultados.json"))
TXT, TXT2, GRID = "#191919", "#666666", "#e6e6e6"
AZUL, NARANJA, AQUA, GRIS = "#257de0", "#f47230", "#00b894", "#9c9c9c"
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 11, "axes.edgecolor": GRID,
                     "axes.labelcolor": TXT2, "xtick.color": TXT2, "ytick.color": TXT2, "text.color": TXT})


def limpiar(ax):
    for s in ["top", "right", "left"]:
        ax.spines[s].set_visible(False)
    ax.tick_params(length=0)


# 1. Log-loss 1X2 (menor = mejor)
filas = sorted(r["precision"], key=lambda f: f["logloss_1x2"])
fig, ax = plt.subplots(figsize=(8, 3.6), dpi=150)
nombres = [f["modelo"] for f in filas]
valores = [f["logloss_1x2"] for f in filas]
colores = [GRIS if f["modelo"].startswith("Mercado") else AZUL for f in filas]
ax.barh(nombres, valores, color=colores, height=0.6)
for i, v in enumerate(valores):
    ax.text(v + 0.0008, i, f"{v:.3f}".replace(".", ","), va="center", fontsize=10, color=TXT)
ax.set_xlim(0.93, 1.005)
ax.invert_yaxis()
ax.grid(axis="x", color=GRID)
ax.set_axisbelow(True)
limpiar(ax)
ax.set_title("Log-loss 1X2 en 922 partidos de prueba (más bajo = mejor)", loc="left", fontsize=12, color=TXT)
ax.set_xlabel("Gris: el mercado (referencia, no es un modelo nuestro)")
fig.tight_layout()
fig.savefig(SALIDA / "logloss.png")

# 2. Calibración 1X2
fig, ax = plt.subplots(figsize=(6.4, 5.4), dpi=150)
ax.plot([0, 1], [0, 1], color=GRIS, lw=1.2, ls="--")
ax.text(0.60, 0.50, "calibración perfecta", color=TXT2, fontsize=9, rotation=40)
for nombre, color in [("Actual (Poisson + forma)", AZUL), ("Dixon-Coles", NARANJA), ("Mercado: bet365", AQUA)]:
    pts = r["calibracion"][nombre]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    ax.plot(xs, ys, color=color, lw=2, marker="o", ms=5, label=nombre)
ETIQ = {"Actual (Poisson + forma)": (0.74, 1.0, "Actual"), "Dixon-Coles": (0.86, 0.95, "Dixon-Coles"),
        "Mercado: bet365": (0.80, 0.86, "bet365")}
for nombre, color in [("Actual (Poisson + forma)", AZUL), ("Dixon-Coles", NARANJA), ("Mercado: bet365", AQUA)]:
    x, y, t = ETIQ[nombre]
    ax.text(x, y, t, color=TXT, fontsize=9, va="center")
ax.set_xlim(0, 1.0)
ax.set_ylim(0, 1.05)
ax.set_xlabel("Probabilidad que dice el modelo")
ax.set_ylabel("Frecuencia real")
ax.grid(color=GRID)
ax.set_axisbelow(True)
limpiar(ax)
ax.legend(frameon=False, loc="upper left", fontsize=9, bbox_to_anchor=(0, 0.92))
ax.set_title("¿El 60 % sale 6 de cada 10 veces? (1X2)", loc="left", fontsize=12)
fig.tight_layout()
fig.savefig(SALIDA / "calibracion.png")

# 3. ROI de los picks con su intervalo del 95 %
p = r["picks"]
fig, ax = plt.subplots(figsize=(8, 3.4), dpi=150)
for i, x in enumerate(p):
    ax.plot(x["roi_ic"], [i, i], color=AZUL, lw=2, solid_capstyle="round")
    ax.plot([x["roi"]], [i], "o", color=AZUL, ms=8, markeredgecolor="white", markeredgewidth=2)
    ax.text(x["roi_ic"][1] + 1, i, f'{x["roi"]:+.1f} %  ({x["picks"]} picks)'.replace(".", ","), va="center", fontsize=10)
ax.axvline(0, color=TXT2, lw=1)
ax.axvline(r["sin_modelo"]["roi"], color=GRIS, lw=1.2, ls="--")
ax.text(r["sin_modelo"]["roi"] - 1, -0.55, "apostar a todo sin modelo", color=TXT2, fontsize=8, ha="right", va="center")
ax.set_yticks(range(len(p)))
ax.set_yticklabels([x["modelo"] for x in p])
ax.set_xlim(-35, 58)
ax.set_ylim(len(p) - 0.5, -0.9)
ax.grid(axis="x", color=GRID)
ax.set_axisbelow(True)
limpiar(ax)
ax.set_xlabel("ROI de los picks (%): punto = resultado, línea = intervalo del 95 %")
ax.set_title("Picks con las reglas de la app (cuota 1,55-1,90, valor ≥ 3 %)", loc="left", fontsize=12)
fig.tight_layout()
fig.savefig(SALIDA / "roi.png")
print("ok")
