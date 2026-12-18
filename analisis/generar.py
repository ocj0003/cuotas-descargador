"""Genera analisis.json: probabilidades Dixon-Coles de los próximos partidos y fichas de equipos."""
import json
from datetime import date, datetime, timezone
from pathlib import Path

from motor.datos import leer_csv
from motor.equipos import fd_desde_app, nombre_desde_fd_liga

from . import dixon_coles as dc
from . import movimientos as mov
from .tabla import fichas, temporada_de

POCOS_PARTIDOS = 10  # un equipo con menos partidos en la ventana del modelo: se avisa en la app

# Ligas con modelo propio (las dos validadas con 3 temporadas) y de dónde salen sus partidos:
# temporadas antiguas (fijas, las de la validación) + las que mantiene el descargador.
# Cada liga tiene su propio modelo: no se mezclan equipos de ligas distintas.
LIGAS_MODELO = {
    "LaLiga": {"codigo": "SP1", "carpetas": ["validacion/datos", "estadisticas"]},
    "Premier League": {"codigo": "E0", "carpetas": ["validacion/datos_premier", "estadisticas/premier"]},
}
LIGA_MODELO = "LaLiga"  # la principal: si no tiene datos, no se genera nada
CARPETAS = LIGAS_MODELO[LIGA_MODELO]["carpetas"]


def a_football_data(nombre_app: str, codigo: str = "SP1"):
    return fd_desde_app(codigo, nombre_app)


def cargar_partidos(raiz: Path, carpetas=CARPETAS):
    """Partidos jugados de todos los CSV. Si un partido sale en varios, gana la carpeta posterior."""
    unicos = {}
    for carpeta in carpetas:
        for archivo in sorted((raiz / carpeta).glob("*.csv")):
            for p in leer_csv(archivo.read_text(encoding="utf-8-sig")):
                unicos[(p.fecha, p.local, p.visitante)] = p
    return sorted(unicos.values(), key=lambda p: (p.fecha, p.local, p.visitante))


def _pct(x):
    return round(100 * x, 1)


def _modelo_de_liga(raiz: Path, codigo: str, carpetas, hoy: date):
    """Modelo Dixon-Coles, fichas y partidos recientes de una liga (o None si no hay datos)."""
    partidos = cargar_partidos(raiz, carpetas)
    if not partidos:
        return None
    modelo = dc.DixonColes().ajustar(partidos, hoy)
    ventana = [p for p in partidos if p.fecha < hoy and (hoy - p.fecha).days <= modelo.dias]
    jugados_ventana = {}
    for p in ventana:
        for e in (p.local, p.visitante):
            jugados_ventana[e] = jugados_ventana.get(e, 0) + 1
    temporada = temporada_de(max(p.fecha for p in partidos))
    equipos = fichas(partidos, temporada, lambda fd: nombre_desde_fd_liga(codigo, fd))
    for fd, ficha in equipos.items():
        f = modelo.fuerza(fd)
        ficha["ataque"] = round(f[0], 3) if f else None
        ficha["defensa"] = round(f[1], 3) if f else None
    return {"codigo": codigo, "modelo": modelo, "ventana": jugados_ventana, "temporada": temporada,
            "datos_hasta": max(p.fecha for p in partidos), "equipos": equipos}


def generar(raiz: Path, hoy: date, ahora: datetime | None = None, seguimiento: dict | None = None) -> dict:
    ligas = {}
    for liga, conf in LIGAS_MODELO.items():
        m = _modelo_de_liga(raiz, conf["codigo"], conf["carpetas"], hoy)
        if m:
            ligas[liga] = m
    if LIGA_MODELO not in ligas:
        raise SystemExit("No hay partidos jugados en los CSV")
    principal = ligas[LIGA_MODELO]
    cuotas = json.loads((raiz / "cuotas.json").read_text(encoding="utf-8"))

    salida_partidos = []
    for p in cuotas.get("partidos", []):
        base = {"fecha": p["fecha"], "local": p["local"], "visitante": p["visitante"]}
        # Cada partido con el modelo de su liga. La Champions no tiene modelo
        # (aunque jueguen equipos españoles o ingleses)
        m = ligas.get(p.get("liga", LIGA_MODELO))
        fl = a_football_data(p["local"], m["codigo"]) if m else None
        fv = a_football_data(p["visitante"], m["codigo"]) if m else None
        if not m or not m["modelo"].listo or not fl or not fv:
            salida_partidos.append({**base, "disponible": False})
            continue
        pr = m["modelo"].predecir(fl, fv)
        salida_partidos.append({
            **base,
            "disponible": True,
            "pocos_datos": min(m["ventana"].get(fl, 0), m["ventana"].get(fv, 0)) < POCOS_PARTIDOS,
            "prob_local": _pct(pr.prob_local), "prob_empate": _pct(pr.prob_empate),
            "prob_visitante": _pct(pr.prob_visitante),
            "goles_local": round(pr.goles_local, 2), "goles_visitante": round(pr.goles_visitante, 2),
            "mas_2_5": _pct(pr.mas_2_5), "ambos_marcan": _pct(pr.ambos_marcan),
            "marcadores": [{"marcador": f"{a}-{b}", "prob": _pct(q)} for a, b, q in pr.marcadores],
        })

    # Equipos: primero los de LaLiga y luego los de la Premier, cada liga por su clasificación
    equipos = []
    for liga, m in ligas.items():
        for ficha in sorted(m["equipos"].values(), key=lambda e: e["posicion"]):
            equipos.append({**ficha, "liga": liga})

    modelo = principal["modelo"]
    return {
        "generado": (ahora or datetime.now(timezone.utc)).isoformat(timespec="seconds"),
        "modelo": {
            "nombre": "Dixon-Coles", "version": dc.VERSION, "xi": dc.XI, "dias": dc.DIAS,
            "partidos_usados": modelo.partidos_usados, "listo": modelo.listo,
        },
        "ligas": [{"liga": liga, "partidos_usados": m["modelo"].partidos_usados, "listo": m["modelo"].listo,
                   "datos_hasta": m["datos_hasta"].isoformat(),
                   "temporada": f"{m['temporada']}/{str(m['temporada'] + 1)[-2:]}"} for liga, m in ligas.items()],
        "datos_hasta": principal["datos_hasta"].isoformat(),
        "temporada": f"{principal['temporada']}/{str(principal['temporada'] + 1)[-2:]}",
        "partidos": salida_partidos,
        "equipos": equipos,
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
