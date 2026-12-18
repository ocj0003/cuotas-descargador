"""Uso: python -m publicador   (lo ejecuta GitHub Actions después del programa de Rust)

Variables de entorno (secretos de GitHub):
  SUPABASE_URL           https://xxxx.supabase.co
  SUPABASE_SECRET_KEY    clave secreta sb_secret_... (solo en GitHub, nunca en la app)
"""
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from motor.datos import leer_csv

from .cliente import ClienteSupabase
from .publicar import comparar_con_registro, comprobar_resultados, guardar_registro, publicar_picks

RAIZ = Path(__file__).resolve().parent.parent


def main() -> int:
    url, clave = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SECRET_KEY")
    if not url or not clave:
        print("ℹ️  Supabase sin configurar (faltan SUPABASE_URL o SUPABASE_SECRET_KEY). No se publica nada.")
        return 0

    cliente = ClienteSupabase(url, clave)
    ahora = datetime.now(timezone.utc)
    registro = RAIZ / "registro"

    print("=== HISTORIAL INALTERABLE (Supabase) ===")
    # 0. Antes de nada: lo que ya estaba guardado en git sigue igual en Supabase
    problemas = comparar_con_registro(cliente, registro)
    if problemas:
        print("❌ El historial de Supabase no coincide con la copia de git:")
        for p in problemas:
            print("   ", p)
        return 1

    # 1. Picks nuevos
    picks = json.loads((RAIZ / "cuotas.json").read_text(encoding="utf-8")).get("picks", [])
    publicar_picks(cliente, picks, ahora)

    # 2. Resultados de los partidos ya jugados
    jugados = []
    # LaLiga en estadisticas/ y la Premier en estadisticas/premier/ (los nombres no se repiten)
    for csv in sorted((RAIZ / "estadisticas").rglob("*.csv")):
        jugados += leer_csv(csv.read_text(encoding="utf-8-sig"))
    comprobar_resultados(cliente, jugados, ahora)

    # 3. Copia en git y verificación de la cadena
    errores = guardar_registro(cliente, registro)
    for tabla, lista in errores.items():
        if lista:
            print(f"❌ Cadena de {tabla} rota:")
            for e in lista:
                print("   ", e)
            return 1
    print("🔒 Cadena de huellas verificada.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
