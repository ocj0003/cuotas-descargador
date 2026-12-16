"""Seguimiento de cuotas: guarda cómo cambian las mejores cuotas 1X2 y las de los picks.

El estado vive en seguimiento_cuotas.json (se guarda en el repositorio).
Cada partido se identifica por sus equipos (nombres de football-data) y el día,
así no le afecta que el descargador cambie cómo escribe los nombres.
Solo se guarda una "toma" nueva cuando alguna cuota cambia: el archivo es pequeño.
Actualizar dos veces con el mismo cuotas.json no cambia nada.
"""
from datetime import datetime, timedelta

from motor.equipos import NOMBRES_APP, nombre_football_data

RESULTADOS = ("1", "X", "2")
MAX_TOMAS = 20          # cambios guardados por partido o pick
DIAS_TRAS_PARTIDO = 2   # pasado este tiempo, el partido se borra del seguimiento
DESTACADO_PCT = 5.0     # cambio a partir del cual la app lo enseña como "cambio de cuota"

_APP_A_FD = {v: k for k, v in NOMBRES_APP.items()}


def _fd(nombre: str) -> str:
    return _APP_A_FD.get(nombre) or nombre_football_data(nombre) or nombre


def clave_partido(p) -> str:
    return f"{_fd(p['local'])}|{_fd(p['visitante'])}|{p['fecha'][:10]}"


def clave_pick(k) -> str:
    return f"{k['id_partido']}|{k['texto']}"


def _parse(iso: str) -> datetime:
    """'2026-12-16T15:39:54.432850551+00:00' o '...000Z' -> datetime con zona."""
    iso = iso.replace("Z", "+00:00")
    base, zona = iso[:19], iso[-6:] if iso[-6] in "+-" else "+00:00"
    return datetime.fromisoformat(base + zona)


def _cuotas_1x2(p):
    c = {"1": p["mejor_local"]["cuota"], "X": p["mejor_empate"]["cuota"], "2": p["mejor_visitante"]["cuota"]}
    return c if all(isinstance(v, (int, float)) and v > 1 for v in c.values()) else None


def vacio():
    return {"version": 1, "ultima_actualizacion": None, "partidos": {}, "picks": {}}


def actualizar(seg: dict, cuotas: dict) -> dict:
    """Añade al seguimiento las cuotas de un cuotas.json. Devuelve el mismo dict."""
    t = cuotas.get("actualizado")
    if not t:
        return seg
    t = _parse(t).isoformat(timespec="seconds")
    if seg["ultima_actualizacion"] and t <= seg["ultima_actualizacion"]:
        return seg  # ya visto (o más antiguo): no se toca nada
    seg["ultima_actualizacion"] = t

    for p in cuotas.get("partidos", []):
        c = _cuotas_1x2(p)
        if not c:
            continue
        e = seg["partidos"].setdefault(clave_partido(p), {"fecha": p["fecha"], "tomas": []})
        e.update(fecha=p["fecha"], local=p["local"], visitante=p["visitante"], visto=t)
        if not e["tomas"] or {r: e["tomas"][-1][r] for r in RESULTADOS} != c:
            e["tomas"] = (e["tomas"] + [{"t": t, **c}])[-MAX_TOMAS:]

    for k in cuotas.get("picks", []):
        if not isinstance(k.get("cuota"), (int, float)):
            continue
        e = seg["picks"].setdefault(clave_pick(k), {"fecha": k["fecha"], "tomas": []})
        e.update(fecha=k["fecha"], visto=t)
        ultima = e["tomas"][-1] if e["tomas"] else None
        if not ultima or (ultima["cuota"], ultima["casa"]) != (k["cuota"], k["casa"]):
            e["tomas"] = (e["tomas"] + [{"t": t, "cuota": k["cuota"], "casa": k["casa"]}])[-MAX_TOMAS:]

    limite = _parse(t) - timedelta(days=DIAS_TRAS_PARTIDO)
    for grupo in ("partidos", "picks"):
        seg[grupo] = {k: v for k, v in sorted(seg[grupo].items()) if _parse(v["fecha"]) >= limite}
    return seg


def _pct(nueva, vieja):
    return round((nueva / vieja - 1) * 100, 1)


def movimientos(seg: dict, cuotas: dict) -> dict:
    """Lo que necesita la app: por partido de cuotas.json, primera cuota vista, último cambio y ahora."""
    partidos = []
    for p in cuotas.get("partidos", []):
        e = seg["partidos"].get(clave_partido(p))
        if not e or not e["tomas"]:
            continue
        primera, actual = e["tomas"][0], e["tomas"][-1]
        anterior = e["tomas"][-2] if len(e["tomas"]) > 1 else None
        partidos.append({
            "fecha": p["fecha"], "local": p["local"], "visitante": p["visitante"],
            "primera": {r: primera[r] for r in RESULTADOS}, "primera_t": primera["t"],
            "actual": {r: actual[r] for r in RESULTADOS}, "actual_desde": actual["t"],
            "anterior": {r: anterior[r] for r in RESULTADOS} if anterior else None,
            "cambio_pct": {r: _pct(actual[r], primera[r]) for r in RESULTADOS},
            "cambios": len(e["tomas"]) - 1,
        })
    # Cuota de cada pick en la última actualización (si ya no sale en cuotas.json, no se sabe y no se pone)
    picks = {k: {"cuota": e["tomas"][-1]["cuota"], "casa": e["tomas"][-1]["casa"]}
             for k, e in seg["picks"].items() if e["tomas"] and e["visto"] == seg["ultima_actualizacion"]}
    return {"actualizado": seg["ultima_actualizacion"], "destacado_pct": DESTACADO_PCT,
            "partidos": partidos, "picks": picks}
