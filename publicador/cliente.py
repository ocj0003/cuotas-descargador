"""Cliente mínimo de la API REST de Supabase (PostgREST), sin librerías externas."""
import json
import urllib.parse
import urllib.request


class ErrorSupabase(Exception):
    pass


class ClienteSupabase:
    def __init__(self, url: str, clave: str, timeout: int = 30):
        self.base = url.rstrip("/") + "/rest/v1/"
        self.cabeceras = {"apikey": clave, "Content-Type": "application/json", "Accept": "application/json"}
        # Las claves nuevas (sb_secret_...) no son JWT: van solo en "apikey".
        # Las antiguas (service_role, un JWT) también necesitan "Authorization".
        if not clave.startswith("sb_"):
            self.cabeceras["Authorization"] = f"Bearer {clave}"
        self.timeout = timeout

    def _peticion(self, metodo, tabla, params=None, cuerpo=None, extra=None):
        url = self.base + tabla + ("?" + urllib.parse.urlencode(params) if params else "")
        datos = json.dumps(cuerpo, ensure_ascii=False).encode("utf-8") if cuerpo is not None else None
        req = urllib.request.Request(url, data=datos, method=metodo, headers={**self.cabeceras, **(extra or {})})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as r:
                texto = r.read().decode("utf-8")
                return json.loads(texto) if texto else []
        except urllib.error.HTTPError as e:
            raise ErrorSupabase(f"{metodo} {tabla}: {e.code} {e.read().decode('utf-8', 'replace')[:300]}") from None

    def leer(self, tabla: str, columnas: str = "*", orden: str = "id.asc", filtros: dict | None = None) -> list[dict]:
        """Lee todas las filas, de 1000 en 1000."""
        filas, desde = [], 0
        while True:
            params = {"select": columnas, "order": orden, **(filtros or {})}
            parte = self._peticion("GET", tabla, params, extra={"Range": f"{desde}-{desde + 999}"})
            filas += parte
            if len(parte) < 1000:
                return filas
            desde += 1000

    def insertar(self, tabla: str, fila: dict) -> dict:
        return self._peticion("POST", tabla, cuerpo=fila, extra={"Prefer": "return=representation"})[0]
