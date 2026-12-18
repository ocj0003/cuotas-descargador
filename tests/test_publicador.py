"""Pruebas del publicador que no necesitan base de datos."""
import json
from unittest import mock

from publicador.canonico import fecha_utc, huella, pick_canonico, verificar_cadena
from publicador.cliente import ClienteSupabase

PICK = {"id_partido": "id1", "fecha": "2026-12-19T13:00:00.000Z", "local": "Sevilla", "visitante": "Racing de Santander",
        "local_fd": "Sevilla", "visitante_fd": "Santander", "texto": "Sevilla: menos de 2,5 goles", "categoria": "goles",
        "cuota": 1.571, "casa": "Betway", "probabilidad": 70.8, "valor": 11.2,
        "apuesta": {"MasMenos": {"est": "Goles", "alcance": "Local", "linea": 2.5, "mas": False}},
        "detalle": {"explicacion": "no forma parte de la huella"}}


def test_canonico_siempre_igual():
    a = pick_canonico(PICK)
    b = pick_canonico(dict(reversed(list(PICK.items()))))  # mismo pick, otro orden de claves
    assert a == b
    assert "detalle" not in json.loads(a)
    assert json.loads(a)["fecha"] == "2026-12-19T13:00:00Z"


def test_fecha_utc():
    assert fecha_utc("2026-12-19T14:00:00+01:00") == "2026-12-19T13:00:00Z"


def test_huella_igual_que_postgres():
    # sha256 de "\nhola", calculado con PostgreSQL: encode(sha256(convert_to(E'\nhola','UTF8')),'hex')
    assert huella(None, "hola") == "208909b0b5f0231a833cbe9c1a8abc0aca6a11b862a4c7efe65eb778a07f3f75"


def test_verificar_cadena_detecta_cambios():
    filas, anterior = [], None
    for i, texto in enumerate(["a", "b", "c"], start=1):
        h = huella(anterior, texto)
        filas.append({"id": i, "canonico": texto, "hash_anterior": anterior, "hash": h})
        anterior = h
    assert verificar_cadena(filas) == []
    filas[1]["canonico"] = "B"
    assert verificar_cadena(filas) == ["id 2: la huella no coincide con su contenido"]
    del filas[1]
    assert "id 3: el enlace con el anterior está roto" in verificar_cadena(filas)


def test_clave_nueva_solo_en_apikey():
    req = _peticion_de_prueba("sb_secret_abc")
    assert req.get_header("Apikey") == "sb_secret_abc" and req.get_header("Authorization") is None


def test_clave_antigua_tambien_en_authorization():
    req = _peticion_de_prueba("eyJhbGciOi.CLAVE")
    assert req.get_header("Authorization") == "Bearer eyJhbGciOi.CLAVE"


def _peticion_de_prueba(clave):
    cli = ClienteSupabase("https://abc.supabase.co/", clave)
    respuesta = mock.MagicMock()
    respuesta.__enter__.return_value.read.return_value = b'[{"id": 1}]'
    with mock.patch("urllib.request.urlopen", return_value=respuesta) as abrir:
        assert cli.insertar("picks", {"canonico": "x"}) == {"id": 1}
    req = abrir.call_args[0][0]
    assert req.full_url == "https://abc.supabase.co/rest/v1/picks" and req.get_method() == "POST"
    return req


def test_cada_pick_con_su_liga():
    """Los picks de la Premier se firman con su liga; los que no la dicen, con LaLiga."""
    from datetime import datetime, timezone
    from publicador.publicar import publicar_picks

    class Cliente:
        def __init__(self):
            self.filas = []

        def leer(self, tabla, columnas, filtros=None):
            return []

        def insertar(self, tabla, fila):
            self.filas.append(fila)

    c = Cliente()
    premier = {**PICK, "id_partido": "p2", "liga": "Premier League"}
    antiguo = {k: v for k, v in PICK.items() if k != "liga"}
    publicar_picks(c, [premier, antiguo], datetime(2020, 1, 1, tzinfo=timezone.utc))
    ligas = [json.loads(f["canonico"])["liga"] for f in c.filas]
    assert ligas == ["Premier League", "LaLiga"]
