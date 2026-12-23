"""Pasos del publicador. Reciben un "cliente" con leer() e insertar() (Supabase o la base de pruebas)."""
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from motor.apuestas import comprobar, desde_json

from .canonico import pick_canonico, resultado_canonico, verificar_cadena

MARGEN_ANTES = timedelta(minutes=5)   # no se publica un pick si faltan menos de 5 minutos
ESPERA_RESULTADO = timedelta(hours=3)  # se busca el resultado 3 horas después del inicio
DIAS_BUSQUEDA = 2                      # el partido en football-data puede ir con ±2 días


def _fecha(iso: str) -> datetime:
    return datetime.fromisoformat(iso.replace("Z", "+00:00"))


def publicar_picks(cliente, picks: list[dict], ahora: datetime) -> list[str]:
    """Guarda los picks nuevos. Devuelve los id_partido publicados."""
    ya = {f["id_partido"] for f in cliente.leer("picks", "id_partido")}
    nuevos = []
    for p in picks:
        if p["id_partido"] in ya:
            continue
        if _fecha(p["fecha"]) - ahora < MARGEN_ANTES:
            print(f"   ⏱️  {p['local']} - {p['visitante']}: el partido ya empieza, no se publica")
            continue
        # Los picks sin "liga" (de antes de la Premier) son de LaLiga.
        # La Serie A usa otro modelo (comb-v1); el resto, el modelo normal.
        canonico = pick_canonico(p, liga=p.get("liga") or "LaLiga", modelo=p.get("modelo") or "actual-v1")
        cliente.insertar("picks", {"canonico": canonico, "detalle": p.get("detalle")})
        nuevos.append(p["id_partido"])
        print(f"   ✅ Publicado: {p['local']} - {p['visitante']} · {p['texto']} · {p['cuota']}")
    return nuevos


def comprobar_resultados(cliente, jugados, ahora: datetime) -> list[str]:
    """Apunta acierto/fallo de los picks cuyos partidos ya se jugaron y están en football-data."""
    pendientes = cliente.leer("historial", "id,id_partido,fecha_partido,local,visitante,hash,estado",
                              filtros={"estado": "eq.pendiente"})
    picks = {f["id_partido"]: f for f in cliente.leer("picks", "id_partido,local_fd,visitante_fd,apuesta")}
    apuntados = []
    for h in pendientes:
        inicio = _fecha(h["fecha_partido"])
        if ahora - inicio < ESPERA_RESULTADO:
            continue
        p = picks[h["id_partido"]]
        partido = next((j for j in jugados if j.local == p["local_fd"] and j.visitante == p["visitante_fd"]
                        and abs((j.fecha - inicio.date()).days) <= DIAS_BUSQUEDA), None)
        if partido is None:
            continue  # todavía no está en football-data: se intentará en la próxima ejecución
        estado = "acierto" if comprobar(desde_json(p["apuesta"]), partido) else "fallo"
        cliente.insertar("resultados", {"canonico": resultado_canonico(
            h["id_partido"], h["hash"], estado, partido.goles_l, partido.goles_v)})
        apuntados.append(h["id_partido"])
        print(f"   {'✅' if estado == 'acierto' else '❌'} {h['local']} - {h['visitante']}: "
              f"{partido.goles_l:g}-{partido.goles_v:g} → {estado}")
    return apuntados


COLUMNAS_REGISTRO = "id,creado_en,canonico,hash_anterior,hash"


def guardar_registro(cliente, carpeta: Path) -> dict:
    """Copia de todo el historial en archivos (quedan en git, fuera de Supabase) y verificación."""
    carpeta.mkdir(parents=True, exist_ok=True)
    errores = {}
    for tabla in ("picks", "resultados"):
        filas = cliente.leer(tabla, COLUMNAS_REGISTRO)
        with open(carpeta / f"{tabla}.jsonl", "w", encoding="utf-8", newline="\n") as f:
            for fila in filas:
                f.write(json.dumps(fila, ensure_ascii=False, sort_keys=True) + "\n")
        errores[tabla] = verificar_cadena(filas)
    return errores


def comparar_con_registro(cliente, carpeta: Path) -> list[str]:
    """Lo que hay en git tiene que seguir igual en Supabase (solo se pueden añadir filas al final)."""
    problemas = []
    for tabla in ("picks", "resultados"):
        archivo = carpeta / f"{tabla}.jsonl"
        if not archivo.exists():
            continue
        guardadas = [json.loads(l) for l in archivo.read_text(encoding="utf-8").splitlines() if l.strip()]
        actuales = {f["id"]: f for f in cliente.leer(tabla, COLUMNAS_REGISTRO)}
        for g in guardadas:
            a = actuales.get(g["id"])
            if a is None:
                problemas.append(f"{tabla} id {g['id']}: estaba en el registro y ha desaparecido")
            elif a["hash"] != g["hash"] or a["canonico"] != g["canonico"]:
                problemas.append(f"{tabla} id {g['id']}: ha cambiado respecto al registro")
    return problemas
