"""Envía los avisos nuevos a cada móvil suscrito."""
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlparse

from publicador.cliente import ClienteSupabase, ErrorSupabase

from . import eventos as ev

BASE_URL = "https://ocj0003.github.io/cuotas-descargador"
ENVIADOS = "avisos_enviados.json"
DIAS_RECORDAR = 30
TABLA = "avisos_suscripciones"
# Solo se envía a los servicios de avisos de Apple, Google, Mozilla y Microsoft
HOSTS = ("web.push.apple.com", "fcm.googleapis.com", "updates.push.services.mozilla.com")


def endpoint_valido(url: str) -> bool:
    u = urlparse(url)
    return u.scheme == "https" and (u.hostname in HOSTS or (u.hostname or "").endswith(".notify.windows.com"))


def todos_los_eventos(raiz: Path, ahora: datetime) -> list[dict]:
    cuotas = json.loads((raiz / "cuotas.json").read_text(encoding="utf-8"))
    analisis_p = raiz / "analisis.json"
    analisis = json.loads(analisis_p.read_text(encoding="utf-8")) if analisis_p.exists() else {}
    registro = raiz / "registro" / "picks.jsonl"
    lineas = registro.read_text(encoding="utf-8").splitlines() if registro.exists() else []
    return (ev.eventos_picks(lineas, ahora) + ev.eventos_cambios(analisis.get("movimientos"), ahora)
            + ev.eventos_favoritos(cuotas.get("partidos", []), ahora))


def leer_enviados(ruta: Path) -> dict:
    return json.loads(ruta.read_text(encoding="utf-8")) if ruta.exists() else {}


def main(raiz: Path = Path(".")) -> int:
    url, clave = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SECRET_KEY")
    vapid, contacto = os.environ.get("VAPID_PRIVATE_KEY"), os.environ.get("VAPID_CONTACTO", BASE_URL)
    if not (url and clave and vapid):
        print("Avisos: faltan SUPABASE_URL, SUPABASE_SECRET_KEY o VAPID_PRIVATE_KEY. No se envía nada.")
        return 0
    from pywebpush import WebPushException, webpush  # solo hace falta si hay que enviar

    ahora = datetime.now(timezone.utc)
    ruta_enviados = raiz / ENVIADOS
    enviados = leer_enviados(ruta_enviados)
    nuevos = [e for e in todos_los_eventos(raiz, ahora) if e["id"] not in enviados]
    if not nuevos:
        print("Avisos: nada nuevo que avisar.")
        return 0

    cliente = ClienteSupabase(url, clave)
    subs = cliente.leer(TABLA, "endpoint,p256dh,auth,prefs", orden="creado_en.asc")
    ok = caducadas = errores = 0
    for s in subs:
        if not endpoint_valido(s["endpoint"]):
            continue
        evs = ev.para_usuario(nuevos, ev.leer_prefs(s.get("prefs")))
        if not evs:
            continue
        try:
            webpush({"endpoint": s["endpoint"], "keys": {"p256dh": s["p256dh"], "auth": s["auth"]}},
                    json.dumps(ev.mensaje(evs, BASE_URL), ensure_ascii=False),
                    vapid_private_key=vapid, vapid_claims={"sub": contacto}, ttl=12 * 3600, timeout=20)
            ok += 1
        except WebPushException as e:
            estado = getattr(e.response, "status_code", None)
            if estado in (404, 410):  # el móvil quitó el permiso o borró la app: se borra la suscripción
                try:
                    cliente._peticion("DELETE", TABLA, {"endpoint": f"eq.{s['endpoint']}"})
                    caducadas += 1
                except ErrorSupabase:
                    errores += 1
            else:
                errores += 1

    # Lo nuevo queda apuntado aunque nadie lo quisiera, para no avisarlo más tarde
    t = ahora.isoformat(timespec="seconds")
    enviados.update({e["id"]: t for e in nuevos})
    limite = (ahora - timedelta(days=DIAS_RECORDAR)).isoformat(timespec="seconds")
    enviados = {k: v for k, v in sorted(enviados.items()) if v >= limite}
    ruta_enviados.write_text(json.dumps(enviados, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Avisos: {len(nuevos)} novedades, {ok} móviles avisados, {caducadas} suscripciones caducadas borradas, {errores} errores.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
