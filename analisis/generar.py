"""Genera analisis.json: probabilidades Dixon-Coles de los próximos partidos y fichas de equipos."""
import json
from datetime import date, datetime, timezone
from pathlib import Path

from motor.datos import leer_csv
from motor.equipos import NOMBRES_APP, nombre_desde_fd, nombre_football_data

from . import dixon_coles as dc
from . import movimientos as mov
from .tabla import fichas, temporada_de

# Temporadas antiguas (fijas, las mismas de la validación) + las que mantiene el descargador
CARPETAS = ["validacion/datos", "estadisticas"]
POCOS_PARTIDOS = 10  # un equipo con menos partidos en la ventana del modelo: se avisa en la app
LIGA_MODELO = "LaLiga"  # la única competición con la que se ha probado el modelo

_APP_A_FD = {v: k for k, v in NOMBRES_APP.items()}


def a_football_data(nombre_app: str):
    return _APP_A_FD.get(nombre_app) or nombre_football_data(nombre_app)


def cargar_partidos(raiz: Path):
    """Partidos jugados de todos los CSV. Si un partido sale en varios, gana la carpeta posterior."""
    unicos = {}
    for carpeta in CARPETAS:
        for archivo in sorted((raiz / carpeta).glob("*.csv")):
            for p in leer_csv(archivo.read_text(encoding="utf-8-sig")):
                unicos[(p.fecha, p.local, p.visitante)] = p
    return sorted(unicos.values(), key=lambda p: (p.fecha, p.local, p.visitante))


def _pct(x):
    return round(100 * x, 1)


def generar(raiz: Path, hoy: date, ahora: datetime | None = None, seguimiento: dict | None = None) -> dict:
    partidos = cargar_partidos(raiz)
    if not partidos:
        raise SystemExit("No hay partidos jugados en los CSV")
    cuotas = json.loads((raiz / "cuotas.json").read_text(encoding="utf-8"))

    modelo = dc.DixonColes().ajustar(partidos, hoy)
    ventana = [p for p in partidos if p.fecha < hoy and (hoy - p.fecha).days <= modelo.dias]
    jugados_ventana = {}
    for p in ventana:
        for e in (p.local, p.visitante):
            jugados_ventana[e] = jugados_ventana.get(e, 0) + 1

    temporada = temporada_de(max(p.fecha for p in partidos))
    equipos = fichas(partidos, temporada, nombre_desde_fd)
    for fd, ficha in equipos.items():
        f = modelo.fuerza(fd)
        ficha["ataque"] = round(f[0], 3) if f else None
        ficha["defensa"] = round(f[1], 3) if f else None

    salida_partidos = []
    for p in cuotas.get("partidos", []):
        fl, fv = a_football_data(p["local"]), a_football_data(p["visitante"])
        base = {"fecha": p["fecha"], "local": p["local"], "visitante": p["visitante"]}
        # El modelo está hecho con partidos de LaLiga: en otras competiciones no se usa
        # (aunque jueguen equipos españoles, p. ej. en la Champions)
        if p.get("liga", LIGA_MODELO) != LIGA_MODELO or not modelo.listo or not fl or not fv:
            salida_partidos.append({**base, "disponible": False})
            continue
        pr = modelo.predecir(fl, fv)
        salida_partidos.append({
            **base,
            "disponible": True,
            "pocos_datos": min(jugados_ventana.get(fl, 0), jugados_ventana.get(fv, 0)) < POCOS_PARTIDOS,
            "prob_local": _pct(pr.prob_local), "prob_empate": _pct(pr.prob_empate),
            "prob_visitante": _pct(pr.prob_visitante),
            "goles_local": round(pr.goles_local, 2), "goles_visitante": round(pr.goles_visitante, 2),
            "mas_2_5": _pct(pr.mas_2_5), "ambos_marcan": _pct(pr.ambos_marcan),
            "marcadores": [{"marcador": f"{a}-{b}", "prob": _pct(q)} for a, b, q in pr.marcadores],
        })

    return {
        "generado": (ahora or datetime.now(timezone.utc)).isoformat(timespec="seconds"),
        "modelo": {
            "nombre": "Dixon-Coles", "version": dc.VERSION, "xi": dc.XI, "dias": dc.DIAS,
            "partidos_usados": modelo.partidos_usados, "listo": modelo.listo,
        },
        "datos_hasta": max(p.fecha for p in partidos).isoformat(),
        "temporada": f"{temporada}/{str(temporada + 1)[-2:]}",
        "partidos": salida_partidos,
        "equipos": sorted(equipos.values(), key=lambda e: e["posicion"]),
        "movimientos": mov.movimientos(seguimiento, cuotas) if seguimiento else None,
    }


SEGUIMIENTO = "seguimiento_cuotas.json"


def actualizar_seguimiento(raiz: Path) -> dict:
    """Lee seguimiento_cuotas.json, le añade el cuotas.json actual y lo guarda."""
    ruta = raiz / SEGUIMIENTO
    seg = json.loads(ruta.read_text(encoding="utf-8")) if ruta.exists() else mov.vacio()
    cuotas = json.loads((raiz / "cuotas.json").read_text(encoding="utf-8"))
    mov.actualizar(seg, cuotas)
    ruta.write_text(json.dumps(seg, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return seg


def main(raiz: Path = Path("."), salida: str = "analisis.json"):
    hoy = datetime.now(timezone.utc).date()
    seg = actualizar_seguimiento(raiz)
    datos = generar(raiz, hoy, seguimiento=seg)
    (raiz / salida).write_text(json.dumps(datos, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    disp = sum(1 for p in datos["partidos"] if p["disponible"])
    print(f"analisis.json: {disp}/{len(datos['partidos'])} partidos con probabilidades, "
          f"{len(datos['equipos'])} equipos, {datos['modelo']['partidos_usados']} partidos en el modelo, "
          f"{sum(1 for p in datos['movimientos']['partidos'] if p['cambios'])} partidos con cambios de cuota")
