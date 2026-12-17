"""Pruebas de los avisos en el móvil (paquete avisos)."""
import json
from datetime import datetime, timezone

import pytest

from avisos import enviar
from avisos import eventos as ev

AHORA = datetime(2026, 12, 17, 12, tzinfo=timezone.utc)


def partido(local, visitante, fecha, c=(2.0, 3.4, 3.8)):
    return {"fecha": fecha, "local": local, "visitante": visitante,
            **{k: {"cuota": v, "casa": "bet365"} for k, v in zip(("mejor_local", "mejor_empate", "mejor_visitante"), c)}}


def mov(local, visitante, fecha, primera, actual):
    pct = {r: round((actual[r] / primera[r] - 1) * 100, 1) for r in "1X2"}
    return {"fecha": fecha, "local": local, "visitante": visitante, "primera": primera, "actual": actual, "cambio_pct": pct}


def linea_pick(i, texto, local, visitante, fecha, cuota=1.65):
    canonico = json.dumps({"texto": texto, "local": local, "visitante": visitante, "fecha": fecha, "cuota": cuota, "casa": "Betway"})
    return json.dumps({"id": i, "hash": f"h{i}", "canonico": canonico})


def test_preferencias_raras_se_arreglan():
    assert ev.leer_prefs(None) == ev.PREFS_INICIALES
    assert ev.leer_prefs({"umbral": 7, "picks": False, "favoritos": ["Betis", 3]}) == \
        {"cambios": True, "umbral": 10, "picks": False, "favoritos": ["Betis"]}


def test_picks_solo_los_que_aun_no_han_empezado():
    lineas = [linea_pick(1, "Osasuna o empate", "Osasuna", "Villarreal", "2026-12-19T17:30:00Z"),
              linea_pick(2, "Viejo", "A", "B", "2026-12-10T17:30:00Z"), ""]
    (e,) = ev.eventos_picks(lineas, AHORA)
    assert e["id"] == "pick:h1" and e["url"] == "/pick/1"
    assert e["titulo"] == "Nuevo pick: Osasuna o empate"
    assert e["cuerpo"] == "Osasuna vs Villarreal · cuota 1,65 en Betway"


def test_cambios_destacados_y_su_id_cambia_con_la_cuota():
    m = mov("Getafe", "Levante", "2026-12-20T15:00:00Z", {"1": 2.6, "X": 3.1, "2": 3.0}, {"1": 2.6, "X": 3.1, "2": 3.2})
    largo = mov("Barcelona", "Real Sociedad", "2026-12-20T20:00:00Z", {"1": 1.3, "X": 6.0, "2": 9.0}, {"1": 1.3, "X": 6.0, "2": 10.0})
    (e,) = ev.eventos_cambios({"partidos": [m, largo]}, AHORA)  # 9 -> 10 apenas mueve la probabilidad
    assert e["titulo"] == "Cambio de cuota: Gana Levante"
    assert e["cuerpo"] == "Getafe vs Levante: 3,00 → 3,20 (↑ 6,7 %)"
    assert e["id"].endswith("|2|3.2") and e["url"].startswith("/partido/")
    assert ev.eventos_cambios(None, AHORA) == []


def test_favoritos_solo_si_el_partido_es_en_menos_de_48_horas():
    ps = [partido("Betis", "Sevilla", "2026-12-18T20:00:00Z"), partido("Betis", "Elche", "2026-12-28T20:00:00Z")]
    (e,) = ev.eventos_favoritos(ps, AHORA)
    assert e["id"] == "fav:Betis|Sevilla|2026-12-18" and e["cuerpo"] == "Mejores cuotas: 2,00 / 3,40 / 3,80"


def test_cada_usuario_recibe_lo_que_ha_pedido():
    pick = {"id": "p", "tipo": "pick", "fecha": "2026-12-19", "equipos": ["Betis", "Sevilla"]}
    cambio6 = {"id": "c", "tipo": "cambio", "fecha": "2026-12-19", "equipos": ["Getafe", "Levante"], "pct": 6.7}
    fav = {"id": "f", "tipo": "favorito", "fecha": "2026-12-19", "equipos": ["Betis", "Sevilla"]}
    fav2 = {"id": "g", "tipo": "favorito", "fecha": "2026-12-19", "equipos": ["Getafe", "Levante"]}
    todos = [fav, cambio6, pick, fav2]
    ids = lambda **p: [e["id"] for e in ev.para_usuario(todos, {**ev.PREFS_INICIALES, **p})]
    assert ids() == ["p"]                                        # umbral 10: el 6,7 % no
    assert ids(umbral=5) == ["p", "c"]
    assert ids(favoritos=["Betis", "Getafe"], umbral=15) == ["p", "g"]  # Betis ya va en el pick: no se repite
    assert ids(picks=False, cambios=False) == []


def test_mensaje_uno_o_resumen():
    e = {"titulo": "T", "cuerpo": "C", "url": "/pick/1"}
    assert ev.mensaje([e], "https://x") == {"title": "T", "body": "C", "url": "https://x/pick/1"}
    m = ev.mensaje([{**e, "titulo": f"T{i}"} for i in range(5)], "https://x")
    assert m["title"] == "CuotaClara: 5 alertas nuevas" and m["body"].endswith("y 2 más") and m["url"] == "https://x/alertas"


def test_solo_servicios_de_avisos_conocidos():
    assert enviar.endpoint_valido("https://web.push.apple.com/QWx")
    assert enviar.endpoint_valido("https://fcm.googleapis.com/fcm/send/x")
    assert enviar.endpoint_valido("https://db5p.notify.windows.com/w/?token=x")
    assert not enviar.endpoint_valido("http://web.push.apple.com/x")
    assert not enviar.endpoint_valido("https://web.push.apple.com.evil.com/x")


class ClienteFalso:
    def __init__(self, subs):
        self.subs, self.borradas = subs, []

    def leer(self, *a, **k):
        return self.subs

    def _peticion(self, metodo, tabla, params=None, **k):
        self.borradas.append(params["endpoint"])


def test_envio_completo(tmp_path, monkeypatch):
    (tmp_path / "registro").mkdir()
    (tmp_path / "registro" / "picks.jsonl").write_text(linea_pick(1, "Osasuna o empate", "Osasuna", "Villarreal", "2026-12-19T17:30:00Z") + "\n")
    (tmp_path / "cuotas.json").write_text(json.dumps({"partidos": []}))
    subs = [{"endpoint": "https://web.push.apple.com/uno", "p256dh": "k", "auth": "a", "prefs": {}},
            {"endpoint": "https://web.push.apple.com/caducada", "p256dh": "k", "auth": "a", "prefs": {}},
            {"endpoint": "https://web.push.apple.com/no-quiere", "p256dh": "k", "auth": "a", "prefs": {"picks": False}},
            {"endpoint": "https://malo.example.com/x", "p256dh": "k", "auth": "a", "prefs": {}}]
    cliente = ClienteFalso(subs)
    enviados = []

    import pywebpush

    class Respuesta:
        status_code = 410

    def webpush(sub, datos, **k):
        if sub["endpoint"].endswith("caducada"):
            raise pywebpush.WebPushException("gone", response=Respuesta())
        enviados.append((sub["endpoint"], json.loads(datos)))

    monkeypatch.setattr(pywebpush, "webpush", webpush)
    monkeypatch.setattr(enviar, "ClienteSupabase", lambda *a: cliente)
    monkeypatch.setenv("SUPABASE_URL", "https://x.supabase.co")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "sb_secret_x")
    monkeypatch.setenv("VAPID_PRIVATE_KEY", "clave")
    monkeypatch.setattr(enviar, "datetime", type("D", (), {"now": staticmethod(lambda tz=None: AHORA)}))

    assert enviar.main(tmp_path) == 0
    assert enviados == [("https://web.push.apple.com/uno", {"title": "Nuevo pick: Osasuna o empate",
                         "body": "Osasuna vs Villarreal · cuota 1,65 en Betway", "url": enviar.BASE_URL + "/pick/1"})]
    assert cliente.borradas == ["eq.https://web.push.apple.com/caducada"]
    assert "pick:h1" in json.loads((tmp_path / "avisos_enviados.json").read_text())

    enviados.clear()
    enviar.main(tmp_path)  # segunda vez: ya estaba enviado
    assert enviados == []


def test_sin_claves_no_hace_nada(monkeypatch, tmp_path, capsys):
    for v in ("SUPABASE_URL", "SUPABASE_SECRET_KEY", "VAPID_PRIVATE_KEY"):
        monkeypatch.delenv(v, raising=False)
    assert enviar.main(tmp_path) == 0
    assert "No se envía nada" in capsys.readouterr().out


def test_la_clave_vapid_de_web_push_sirve_para_firmar():
    """El formato que da 'npx web-push generate-vapid-keys' lo entiende pywebpush (clave de prueba, no se usa)."""
    from py_vapid import Vapid
    v = Vapid.from_string("B5gMgCXIxCg4hNqR5eWZdECKk_Tw1nVq-B4omEUHQwg")
    cab = v.sign({"sub": "mailto:x@example.com", "aud": "https://web.push.apple.com", "exp": 9999999999})
    assert cab["Authorization"].startswith("vapid t=")


def test_cifrado_y_firma_reales(monkeypatch):
    """Llamada real a pywebpush (cifra y firma) con el envío HTTP simulado."""
    import base64

    import pywebpush
    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import ec

    clave_movil = ec.generate_private_key(ec.SECP256R1())
    publica = clave_movil.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    b64 = lambda b: base64.urlsafe_b64encode(b).decode().rstrip("=")
    llamadas = []

    class Resp:
        status_code = 201
        text = ""

    monkeypatch.setattr(pywebpush.requests, "post", lambda url, **k: llamadas.append((url, k)) or Resp())
    pywebpush.webpush({"endpoint": "https://web.push.apple.com/prueba", "keys": {"p256dh": b64(publica), "auth": b64(b"0123456789abcdef")}},
                      json.dumps({"title": "Hola"}), vapid_private_key="B5gMgCXIxCg4hNqR5eWZdECKk_Tw1nVq-B4omEUHQwg",
                      vapid_claims={"sub": "mailto:x@example.com"}, ttl=3600, timeout=20)
    ((url, k),) = llamadas
    assert url == "https://web.push.apple.com/prueba"
    assert k["headers"]["authorization"].startswith("vapid t=") or k["headers"].get("Authorization", "").startswith("vapid")
    assert k["headers"]["content-encoding"] == "aes128gcm" and k["headers"]["ttl"] == "3600"
