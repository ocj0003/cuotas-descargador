"""Forma canónica (siempre idéntica) de un pick y de un resultado, y su huella."""
import hashlib
import json
from datetime import datetime, timezone

LIGA = "LaLiga"
MODELO = "actual-v1"  # cambiar si se cambia el modelo de los picks


def a_texto(datos: dict) -> str:
    """JSON siempre igual: claves ordenadas, sin espacios, con tildes tal cual."""
    return json.dumps(datos, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def fecha_utc(iso: str) -> str:
    """'2026-12-19T13:00:00.000Z' -> '2026-12-19T13:00:00Z'."""
    f = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    if f.tzinfo is None:
        f = f.replace(tzinfo=timezone.utc)
    return f.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def pick_canonico(pick: dict, liga: str = LIGA, modelo: str = MODELO) -> str:
    """El pick de cuotas.json en su forma firmada (sin el detalle, que no forma parte de la huella)."""
    return a_texto({
        "id_partido": pick["id_partido"],
        "fecha": fecha_utc(pick["fecha"]),
        "liga": liga,
        "local": pick["local"],
        "visitante": pick["visitante"],
        "local_fd": pick.get("local_fd"),
        "visitante_fd": pick.get("visitante_fd"),
        "texto": pick["texto"],
        "categoria": pick["categoria"],
        "cuota": pick["cuota"],
        "casa": pick["casa"],
        "probabilidad": pick["probabilidad"],
        "valor": pick["valor"],
        "apuesta": pick["apuesta"],
        "modelo": modelo,
    })


def resultado_canonico(id_partido: str, hash_pick: str, estado: str, goles_local, goles_visitante,
                       fuente: str = "football-data.co.uk") -> str:
    return a_texto({
        "id_partido": id_partido,
        "hash_pick": hash_pick,
        "estado": estado,
        "goles_local": goles_local,
        "goles_visitante": goles_visitante,
        "fuente": fuente,
    })


def huella(anterior, canonico: str) -> str:
    """Igual que en la base de datos: sha256(anterior + salto de línea + canónico)."""
    return hashlib.sha256(((anterior or "") + "\n" + canonico).encode("utf-8")).hexdigest()


def verificar_cadena(filas: list[dict]) -> list[str]:
    """Comprueba la cadena de huellas (filas ordenadas por id). Devuelve los errores encontrados."""
    errores, anterior = [], None
    for f in filas:
        if f.get("hash_anterior") != anterior:
            errores.append(f"id {f['id']}: el enlace con el anterior está roto")
        if huella(anterior, f["canonico"]) != f["hash"]:
            errores.append(f"id {f['id']}: la huella no coincide con su contenido")
        anterior = f["hash"]
    return errores
