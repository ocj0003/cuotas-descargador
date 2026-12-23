"""Añade a cuotas.json los picks EXPERIMENTALES de la Ligue 1 (modelo enriquecido).

Se ejecuta en GitHub Actions DESPUÉS del descargador de Rust y ANTES del publicador.
Apuesta a resultado 1X2 y a más/menos 2,5 goles. No toca las demás ligas.

  python -m analisis.picks_experimentales_ligue1
"""
import json
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

from analisis.experimental_ligue1 import LIGA, nombre_fd, picks_ligue1
from motor.apuestas import Alcance, MasMenos, Resultado, a_json, categoria, texto_apuesta
from motor.datos import leer_csv
from motor.modelo import Estadistica

RAIZ = Path(__file__).resolve().parent.parent
CARPETAS = ["estadisticas/francia", "validacion/datos_francia"]
MODELO = "comb-ligue1-v1"


def cargar_jugados() -> list:
    unicos = {}
    for carpeta in CARPETAS:
        for archivo in sorted((RAIZ / carpeta).glob("*.csv")):
            for p in leer_csv(archivo.read_text(encoding="utf-8-sig")):
                unicos[(p.fecha, p.local, p.visitante)] = p
    return sorted(unicos.values(), key=lambda p: (p.fecha, p.local, p.visitante))


def _id(fecha: str, local_fd: str, visitante_fd: str) -> str:
    dia = fecha[:10]
    limpio = lambda s: "".join(c for c in unicodedata.normalize("NFKD", s.lower()) if c.isalnum())
    return f"ligue1-{dia}-{limpio(local_fd)}-{limpio(visitante_fd)}"


def proximos_ligue1(cuotas: dict) -> list[dict]:
    """Partidos de la Ligue 1 de cuotas.json, con nombres fd y cuotas de 1X2 y goles."""
    proximos = []
    for p in cuotas.get("partidos", []):
        if p.get("liga") != LIGA:
            continue
        fl, fv = nombre_fd(p["local"]), nombre_fd(p["visitante"])
        if not fl or not fv:
            print(f"   ⚠️  Equipo no reconocido en la Ligue 1: {p['local']} vs {p['visitante']} (sin pick)")
            continue
        cs = {"1": p["mejor_local"]["cuota"], "X": p["mejor_empate"]["cuota"], "2": p["mejor_visitante"]["cuota"]}
        casas = {"1": p["mejor_local"]["casa"], "X": p["mejor_empate"]["casa"], "2": p["mejor_visitante"]["casa"]}
        if p.get("mas_25"):
            cs["Más 2,5"], casas["Más 2,5"] = p["mas_25"]["cuota"], p["mas_25"]["casa"]
        if p.get("menos_25"):
            cs["Menos 2,5"], casas["Menos 2,5"] = p["menos_25"]["cuota"], p["menos_25"]["casa"]
        proximos.append({"fecha": p["fecha"], "local": fl, "visitante": fv,
                         "local_app": p["local"], "visitante_app": p["visitante"], "cuotas": cs, "casas": casas})
    return proximos


def _apuesta(mercado: str):
    if mercado in ("1", "X", "2"):
        return Resultado(mercado)
    return MasMenos(Estadistica.Goles, Alcance.Total, 2.5, mercado == "Más 2,5")


def formatear(pick: dict) -> dict:
    ap = _apuesta(pick["mercado"])
    return {
        "id_partido": _id(pick["fecha"], pick["local"], pick["visitante"]),
        "fecha": pick["fecha"],
        "local": pick["local_app"], "visitante": pick["visitante_app"],
        "local_fd": pick["local"], "visitante_fd": pick["visitante"],
        "texto": texto_apuesta(ap, pick["local_app"], pick["visitante_app"]),
        "categoria": categoria(ap),
        "cuota": pick["cuota"], "casa": pick["casa"],
        "probabilidad": round(pick["probabilidad"] * 1000) / 10.0,
        "valor": round(pick["valor"] * 1000) / 10.0,
        "apuesta": a_json(ap),
        "liga": LIGA,
        "modelo": MODELO,
        "detalle": None,
    }


def generar(raiz: Path, hoy=None) -> list[dict]:
    cuotas = json.loads((raiz / "cuotas.json").read_text(encoding="utf-8"))
    proximos = proximos_ligue1(cuotas)
    if not proximos:
        return []
    hoy = hoy or datetime.now(timezone.utc).date()
    return [formatear(p) for p in picks_ligue1(cargar_jugados(), proximos, hoy)]


def main() -> int:
    ruta = RAIZ / "cuotas.json"
    cuotas = json.loads(ruta.read_text(encoding="utf-8"))
    nuevos = generar(RAIZ)
    if not nuevos:
        print("ℹ️  Ligue 1: ningún pick esta vez.")
        return 0
    cuotas["picks"] = cuotas.get("picks", []) + nuevos
    ruta.write_text(json.dumps(cuotas, ensure_ascii=False), encoding="utf-8")
    print(f"🧪 Ligue 1 (en pruebas): {len(nuevos)} picks añadidos a cuotas.json")
    for p in nuevos:
        print(f"   {p['local']} - {p['visitante']} · {p['texto']} · {p['cuota']} ({p['casa']})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
