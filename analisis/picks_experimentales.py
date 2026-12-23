"""Añade a cuotas.json los picks EXPERIMENTALES de la Serie A (modelo comb).

Se ejecuta en GitHub Actions DESPUÉS del descargador de Rust y ANTES del publicador,
porque el publicador lee los picks de cuotas.json.

  python -m analisis.picks_experimentales

Los picks de LaLiga, Premier y Bundesliga NO se tocan: los sigue calculando el
descargador de Rust con su modelo normal. Aquí solo se añaden los de la Serie A.
"""
import json
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

from analisis.experimental import LIGA, nombre_fd, picks_serie_a
from motor.datos import leer_csv

RAIZ = Path(__file__).resolve().parent.parent
# La Serie A: estadísticas que mantiene el descargador + temporadas antiguas de la validación
CARPETAS = ["estadisticas/italia", "validacion/datos_italia"]
MODELO = "comb-v1"


def cargar_jugados() -> list:
    unicos = {}
    for carpeta in CARPETAS:
        for archivo in sorted((RAIZ / carpeta).glob("*.csv")):
            for p in leer_csv(archivo.read_text(encoding="utf-8-sig")):
                unicos[(p.fecha, p.local, p.visitante)] = p
    return sorted(unicos.values(), key=lambda p: (p.fecha, p.local, p.visitante))


def _id(fecha: str, local_fd: str, visitante_fd: str) -> str:
    """Identificador estable de un pick de la Serie A (siempre el mismo para el mismo partido)."""
    dia = fecha[:10]
    limpio = lambda s: "".join(c for c in unicodedata.normalize("NFKD", s.lower())
                               if c.isalnum())
    return f"seriea-{dia}-{limpio(local_fd)}-{limpio(visitante_fd)}"


def proximos_serie_a(cuotas: dict) -> list[dict]:
    """Partidos de la Serie A de cuotas.json, con nombres de football-data y cuotas por mercado."""
    proximos = []
    for p in cuotas.get("partidos", []):
        if p.get("liga") != LIGA:
            continue
        fl, fv = nombre_fd(p["local"]), nombre_fd(p["visitante"])
        if not fl or not fv:
            print(f"   ⚠️  Equipo no reconocido en la Serie A: {p['local']} vs {p['visitante']} (sin pick)")
            continue
        proximos.append({
            "fecha": p["fecha"], "local": fl, "visitante": fv,
            "local_app": p["local"], "visitante_app": p["visitante"],
            "cuotas": {"1": p["mejor_local"]["cuota"], "X": p["mejor_empate"]["cuota"], "2": p["mejor_visitante"]["cuota"]},
            "casas": {"1": p["mejor_local"]["casa"], "X": p["mejor_empate"]["casa"], "2": p["mejor_visitante"]["casa"]},
        })
    return proximos


def formatear(pick: dict) -> dict:
    """Pasa un pick del modelo a la forma que espera el publicador y la app."""
    texto = {"1": f"Gana {pick['local_app']}", "X": "Empate"}.get(pick["mercado"], f"Gana {pick['visitante_app']}")
    return {
        "id_partido": _id(pick["fecha"], pick["local"], pick["visitante"]),
        "fecha": pick["fecha"],
        "local": pick["local_app"], "visitante": pick["visitante_app"],
        "local_fd": pick["local"], "visitante_fd": pick["visitante"],
        "texto": texto,
        "categoria": "resultado",
        "cuota": pick["cuota"], "casa": pick["casa"],
        "probabilidad": round(pick["probabilidad"] * 1000) / 10.0,
        "valor": round(pick["valor"] * 1000) / 10.0,
        "apuesta": {"Resultado": pick["mercado"]},
        "liga": LIGA,
        "modelo": MODELO,
        "detalle": None,
    }


def generar(raiz: Path, hoy=None) -> list[dict]:
    """Devuelve los picks de la Serie A para los partidos de cuotas.json (lista, puede ir vacía)."""
    ruta = raiz / "cuotas.json"
    cuotas = json.loads(ruta.read_text(encoding="utf-8"))
    proximos = proximos_serie_a(cuotas)
    if not proximos:
        return []
    hoy = hoy or datetime.now(timezone.utc).date()
    picks = picks_serie_a(cargar_jugados(), proximos, hoy)
    return [formatear(p) for p in picks]


def main() -> int:
    ruta = RAIZ / "cuotas.json"
    cuotas = json.loads(ruta.read_text(encoding="utf-8"))
    nuevos = generar(RAIZ)
    if not nuevos:
        print("ℹ️  Serie A: ningún pick esta vez.")
        return 0
    cuotas["picks"] = cuotas.get("picks", []) + nuevos
    ruta.write_text(json.dumps(cuotas, ensure_ascii=False), encoding="utf-8")
    print(f"🧪 Serie A (en pruebas): {len(nuevos)} picks añadidos a cuotas.json")
    for p in nuevos:
        print(f"   {p['local']} - {p['visitante']} · {p['texto']} · {p['cuota']} ({p['casa']})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
