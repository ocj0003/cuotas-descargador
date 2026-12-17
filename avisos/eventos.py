"""De los datos de una actualización salen los "eventos" que se pueden avisar.

Cada evento tiene un id estable: así un mismo aviso no se manda dos veces.
Las reglas son las mismas que la pantalla de Alertas de la app (src/logica/alertas.ts).
"""
import json
from datetime import datetime, timedelta
from urllib.parse import quote

UMBRALES = (5, 10, 15)
PREFS_INICIALES = {"cambios": True, "umbral": 10, "picks": True, "favoritos": []}
MIN_PUNTOS = 1.5   # un cambio de cuota que apenas mueve la probabilidad no se avisa
HORAS_FAVORITOS = 48  # los partidos de tus equipos se recuerdan cuando faltan 2 días o menos


def _dt(iso: str) -> datetime:
    return datetime.fromisoformat(iso.replace("Z", "+00:00"))


def _numero(x, decimales=2) -> str:
    return f"{x:.{decimales}f}".replace(".", ",")


def _ruta_partido(fecha: str, local: str, visitante: str) -> str:
    # igual que la app: /partido/<fecha|local|visitante codificado>
    return "/partido/" + quote(quote(f"{fecha}|{local}|{visitante}", safe=""), safe="")


def leer_prefs(g) -> dict:
    """Mismas reglas que leerPrefs() de la app: lo raro o antiguo se arregla."""
    g = g if isinstance(g, dict) else {}
    return {
        "cambios": g["cambios"] if isinstance(g.get("cambios"), bool) else True,
        "umbral": g["umbral"] if g.get("umbral") in UMBRALES else 10,
        "picks": g["picks"] if isinstance(g.get("picks"), bool) else True,
        "favoritos": [x for x in g.get("favoritos", []) if isinstance(x, str)][:40]
        if isinstance(g.get("favoritos"), list) else [],
    }


def eventos_picks(lineas_registro, ahora: datetime) -> list[dict]:
    """Picks publicados (registro/picks.jsonl) cuyo partido aún no ha empezado."""
    out = []
    for linea in lineas_registro:
        if not linea.strip():
            continue
        fila = json.loads(linea)
        p = json.loads(fila["canonico"])
        if _dt(p["fecha"]) <= ahora:
            continue
        out.append({
            "id": f"pick:{fila['hash']}", "tipo": "pick", "fecha": p["fecha"],
            "equipos": [p["local"], p["visitante"]],
            "titulo": f"Nuevo pick: {p['texto']}",
            "cuerpo": f"{p['local']} vs {p['visitante']} · cuota {_numero(p['cuota'])} en {p['casa']}",
            "url": f"/pick/{fila['id']}",
        })
    return out


def eventos_cambios(movimientos: dict | None, ahora: datetime) -> list[dict]:
    """Cambios de cuota destacados (5 % o más y al menos 1,5 puntos de probabilidad)."""
    out = []
    for m in (movimientos or {}).get("partidos", []):
        if _dt(m["fecha"]) <= ahora:
            continue
        for r in ("1", "X", "2"):
            de, a, pct = m["primera"][r], m["actual"][r], m["cambio_pct"][r]
            puntos = (1 / a - 1 / de) * 100
            if abs(pct) < UMBRALES[0] or abs(puntos) < MIN_PUNTOS:
                continue
            nombre = f"Gana {m['local']}" if r == "1" else f"Gana {m['visitante']}" if r == "2" else "Empate"
            flecha = "↓" if pct < 0 else "↑"
            out.append({
                # con la cuota actual en el id: si vuelve a cambiar, es un aviso nuevo
                "id": f"cambio:{m['local']}|{m['visitante']}|{m['fecha'][:10]}|{r}|{a}", "tipo": "cambio",
                "fecha": m["fecha"], "equipos": [m["local"], m["visitante"]], "pct": pct,
                "titulo": f"Cambio de cuota: {nombre}",
                "cuerpo": f"{m['local']} vs {m['visitante']}: {_numero(de)} → {_numero(a)} ({flecha} {_numero(abs(pct), 1)} %)",
                "url": _ruta_partido(m["fecha"], m["local"], m["visitante"]),
            })
    return out


def eventos_favoritos(partidos, ahora: datetime, horas: int = HORAS_FAVORITOS) -> list[dict]:
    """Recordatorio, una vez, de los partidos que empiezan en las próximas 48 horas
    (se avisa a quien tenga a uno de los dos equipos como favorito)."""
    out = []
    for p in partidos:
        if not ahora < _dt(p["fecha"]) <= ahora + timedelta(hours=horas):
            continue
        out.append({
            "id": f"fav:{p['local']}|{p['visitante']}|{p['fecha'][:10]}", "tipo": "favorito",
            "fecha": p["fecha"], "equipos": [p["local"], p["visitante"]],
            "titulo": f"Juega tu equipo: {p['local']} vs {p['visitante']}",
            "cuerpo": "Mejores cuotas: " + " / ".join(_numero(p[k]["cuota"]) for k in ("mejor_local", "mejor_empate", "mejor_visitante")),
            "url": _ruta_partido(p["fecha"], p["local"], p["visitante"]),
        })
    return out


def para_usuario(eventos, prefs: dict) -> list[dict]:
    """Los eventos que quiere recibir alguien con estas preferencias."""
    elegidos, partidos_con_aviso = [], set()
    for e in sorted(eventos, key=lambda e: ({"pick": 0, "cambio": 1, "favorito": 2}[e["tipo"]], e["fecha"])):
        clave = (tuple(e["equipos"]), e["fecha"][:10])
        quiere = ((e["tipo"] == "pick" and prefs["picks"])
                  or (e["tipo"] == "cambio" and prefs["cambios"] and abs(e["pct"]) >= prefs["umbral"])
                  # el recordatorio de un favorito no se manda si ese partido ya va en otro aviso
                  or (e["tipo"] == "favorito" and bool(set(e["equipos"]) & set(prefs["favoritos"])) and clave not in partidos_con_aviso))
        if not quiere:
            continue
        partidos_con_aviso.add(clave)
        elegidos.append(e)
    return elegidos


def mensaje(eventos, base_url: str) -> dict:
    """Un solo aviso por usuario y actualización: si hay varias cosas, se resumen."""
    if len(eventos) == 1:
        e = eventos[0]
        return {"title": e["titulo"], "body": e["cuerpo"], "url": base_url + e["url"]}
    lineas = [e["titulo"] for e in eventos[:3]] + ([f"y {len(eventos) - 3} más"] if len(eventos) > 3 else [])
    return {"title": f"CuotaClara: {len(eventos)} alertas nuevas", "body": "\n".join(lineas), "url": base_url + "/alertas"}
