"""Tipos de apuesta, su texto para el usuario, cómo se comprueban y el catálogo de OddsPapi.

En JSON se guardan igual que en Rust, por ejemplo:
  {"Resultado": "1"}, {"DobleOportunidad": "1X"}, {"AmbosMarcan": true},
  {"MasMenos": {"est": "Goles", "alcance": "Local", "linea": 2.5, "mas": false}}
"""
import math
from dataclasses import dataclass
from enum import Enum

from .datos import PartidoJugado
from .modelo import Estadistica


class Alcance(Enum):
    Total = "Total"
    Local = "Local"
    Visitante = "Visitante"


@dataclass(frozen=True)
class Resultado:
    r: str  # "1", "X" o "2"


@dataclass(frozen=True)
class DobleOportunidad:
    d: str  # "1X", "12" o "2X"


@dataclass(frozen=True)
class AmbosMarcan:
    si: bool


@dataclass(frozen=True)
class MasMenos:
    est: Estadistica
    alcance: Alcance
    linea: float
    mas: bool


def a_json(a):
    if isinstance(a, Resultado):
        return {"Resultado": a.r}
    if isinstance(a, DobleOportunidad):
        return {"DobleOportunidad": a.d}
    if isinstance(a, AmbosMarcan):
        return {"AmbosMarcan": a.si}
    return {"MasMenos": {"est": a.est.name, "alcance": a.alcance.value, "linea": a.linea, "mas": a.mas}}


def desde_json(j):
    if "Resultado" in j:
        return Resultado(j["Resultado"])
    if "DobleOportunidad" in j:
        return DobleOportunidad(j["DobleOportunidad"])
    if "AmbosMarcan" in j:
        return AmbosMarcan(bool(j["AmbosMarcan"]))
    m = j["MasMenos"]
    return MasMenos(Estadistica[m["est"]], Alcance(m["alcance"]), float(m["linea"]), bool(m["mas"]))


def categoria(a) -> str:
    if isinstance(a, MasMenos):
        return a.est.nombre
    if isinstance(a, AmbosMarcan):
        return "ambos marcan"
    return "resultado"


# ---------------------------------------------------------------------
#  Texto que ve el usuario. Ej: "Sevilla: más de 4,5 córners"
# ---------------------------------------------------------------------

def _linea_es(l: float) -> str:
    return f"{l:.1f}".replace(".", ",")


def _primera_mayuscula(t: str) -> str:
    return t[:1].upper() + t[1:] if t else ""


def texto_apuesta(a, local: str, visitante: str) -> str:
    if isinstance(a, Resultado):
        return {"1": f"Gana {local}", "X": "Empate"}.get(a.r, f"Gana {visitante}")
    if isinstance(a, DobleOportunidad):
        return {"1X": f"{local} o empate", "12": f"Gana {local} o {visitante} (no empate)"}.get(
            a.d, f"{visitante} o empate")
    if isinstance(a, AmbosMarcan):
        return f"Ambos marcan: {'Sí' if a.si else 'No'}"
    cuanto = f"{'más de' if a.mas else 'menos de'} {_linea_es(a.linea)} {a.est.nombre}"
    if a.alcance is Alcance.Total:
        return _primera_mayuscula(f"{cuanto} en el partido")
    if a.est is Estadistica.Paradas:
        return f"Portero del {local if a.alcance is Alcance.Local else visitante}: {cuanto}"
    return f"{local if a.alcance is Alcance.Local else visitante}: {cuanto}"


# ---------------------------------------------------------------------
#  ¿Ha salido la apuesta? (para el historial de aciertos)
# ---------------------------------------------------------------------

def comprobar(a, p: PartidoJugado) -> bool:
    if isinstance(a, Resultado):
        return {"1": p.goles_l > p.goles_v, "X": p.goles_l == p.goles_v}.get(a.r, p.goles_l < p.goles_v)
    if isinstance(a, DobleOportunidad):
        return {"1X": p.goles_l >= p.goles_v, "12": p.goles_l != p.goles_v}.get(a.d, p.goles_l <= p.goles_v)
    if isinstance(a, AmbosMarcan):
        return (p.goles_l > 0.0 and p.goles_v > 0.0) == a.si
    l, v = a.est.valores(p, 0.0, False)
    valor = {Alcance.Total: l + v, Alcance.Local: l, Alcance.Visitante: v}[a.alcance]
    return (valor > a.linea) == a.mas


# ---------------------------------------------------------------------
#  Catálogo de mercados de OddsPapi -> nuestras apuestas
# ---------------------------------------------------------------------

_MAS_MENOS = {
    "totals": (Estadistica.Goles, Alcance.Total),
    "teamtotals-team1": (Estadistica.Goles, Alcance.Local),
    "teamtotals-team2": (Estadistica.Goles, Alcance.Visitante),
    "totals-corners": (Estadistica.Corners, Alcance.Total),
    "teamtotals-corners-team1": (Estadistica.Corners, Alcance.Local),
    "teamtotals-corners-team2": (Estadistica.Corners, Alcance.Visitante),
    "totals-yellow-cards": (Estadistica.Amarillas, Alcance.Total),
    "teamtotals-yellow-cards-team1": (Estadistica.Amarillas, Alcance.Local),
    "teamtotals-yellow-cards-team2": (Estadistica.Amarillas, Alcance.Visitante),
    "totals-shots": (Estadistica.Tiros, Alcance.Total),
    "teamtotals-shots-team1": (Estadistica.Tiros, Alcance.Local),
    "teamtotals-shots-team2": (Estadistica.Tiros, Alcance.Visitante),
    "totals-saves": (Estadistica.Paradas, Alcance.Total),
    "teamtotals-saves-team1": (Estadistica.Paradas, Alcance.Local),
    "teamtotals-saves-team2": (Estadistica.Paradas, Alcance.Visitante),
}


def texto_id(v) -> str:
    """Un id de la API como texto (puede venir como número o como texto)."""
    if v is None:
        return ""
    if isinstance(v, str):
        return v
    if isinstance(v, bool):
        return "true" if v else "false"
    return str(v)


def _numero(v):
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def traducir_catalogo(catalogo) -> dict:
    """Traduce el catálogo (/markets) a: id de mercado -> {id de resultado -> apuesta}."""
    lista = catalogo if isinstance(catalogo, list) else (catalogo or {}).get("data") if isinstance(catalogo, dict) else None
    mapa = {}
    for m in lista if isinstance(lista, list) else []:
        if not isinstance(m, dict) or m.get("period") != "fulltime":
            continue  # solo partido completo (sin primera parte, prórroga...)
        tipo = m.get("marketType") if isinstance(m.get("marketType"), str) else ""
        linea = _numero(m.get("handicap"))
        linea = 0.0 if linea is None else linea
        id_mercado = texto_id(m.get("marketId"))

        # Más/menos: solo líneas ",5" (sin devoluciones)
        tipo_mm = _MAS_MENOS.get(tipo) if abs(math.fmod(linea, 1.0) - 0.5) < 1e-9 else None

        resultados = {}
        for o in m.get("outcomes") or []:
            if not isinstance(o, dict):
                continue
            id_r = texto_id(o.get("outcomeId"))
            nombre = o.get("outcomeName") if isinstance(o.get("outcomeName"), str) else ""
            apuesta = None
            if tipo == "1x2" and nombre in ("1", "X", "2"):
                apuesta = Resultado(nombre)
            elif tipo == "doublechance" and nombre in ("1X", "12", "2X"):
                apuesta = DobleOportunidad(nombre)
            elif tipo == "bothteamsscore" and nombre in ("Yes", "No"):
                apuesta = AmbosMarcan(nombre == "Yes")
            elif nombre in ("Over", "Under") and tipo_mm:
                apuesta = MasMenos(tipo_mm[0], tipo_mm[1], linea, nombre == "Over")
            if apuesta is not None:
                resultados[id_r] = apuesta
        if resultados:
            mapa[id_mercado] = resultados
    return mapa
