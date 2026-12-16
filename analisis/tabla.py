"""Fichas de los equipos con los partidos jugados de la temporada (CSV de football-data)."""
from collections import defaultdict
from datetime import date


def temporada_de(d: date) -> int:
    """Año en que empieza la temporada de una fecha (agosto 2026 - mayo 2027 -> 2026)."""
    return d.year if d.month >= 7 else d.year - 1


def _resultado(gf, gc):
    return "V" if gf > gc else "E" if gf == gc else "D"


def _pct(a, b):
    return round(100 * a / b, 1) if b else None


def _media(a, b):
    return round(a / b, 2) if b else None


def fichas(partidos, temporada: int, nombre, n_forma=5):
    """Ficha de cada equipo que ha jugado en `temporada`.

    `nombre` pasa del nombre de football-data al que se enseña en la app.
    Devuelve {nombre_fd: ficha}; la clasificación se ordena por puntos,
    diferencia de goles y goles a favor (el desempate oficial de LaLiga
    usa antes el enfrentamiento directo, por eso es aproximada).
    """
    jugados = sorted((p for p in partidos if temporada_de(p.fecha) == temporada),
                     key=lambda p: (p.fecha, p.local, p.visitante))
    por_equipo = defaultdict(list)  # equipo -> [(fecha, rival, en_casa, gf, gc)]
    for p in jugados:
        gl, gv = int(p.goles_l), int(p.goles_v)
        por_equipo[p.local].append((p.fecha, p.visitante, True, gl, gv))
        por_equipo[p.visitante].append((p.fecha, p.local, False, gv, gl))

    res = {}
    for eq, ps in por_equipo.items():
        def resumen(lista):
            g = sum(1 for *_, gf, gc in lista if gf > gc)
            e = sum(1 for *_, gf, gc in lista if gf == gc)
            gf = sum(x[3] for x in lista)
            gc = sum(x[4] for x in lista)
            return {"pj": len(lista), "g": g, "e": e, "p": len(lista) - g - e, "gf": gf, "gc": gc,
                    "pts": 3 * g + e, "gf_media": _media(gf, len(lista)), "gc_media": _media(gc, len(lista))}

        total = resumen(ps)
        n = len(ps)
        res[eq] = {
            "nombre": nombre(eq),
            **total,
            "dg": total["gf"] - total["gc"],
            "casa": resumen([x for x in ps if x[2]]),
            "fuera": resumen([x for x in ps if not x[2]]),
            "mas_2_5_pct": _pct(sum(1 for *_, gf, gc in ps if gf + gc > 2), n),
            "ambos_marcan_pct": _pct(sum(1 for *_, gf, gc in ps if gf > 0 and gc > 0), n),
            "porteria_cero_pct": _pct(sum(1 for *_, gf, gc in ps if gc == 0), n),
            "sin_marcar_pct": _pct(sum(1 for *_, gf, gc in ps if gf == 0), n),
            # los últimos partidos, del más reciente al más antiguo
            "forma": [{"fecha": f.isoformat(), "rival": nombre(r), "en_casa": c,
                       "marcador": f"{gf}-{gc}" if c else f"{gc}-{gf}", "resultado": _resultado(gf, gc)}
                      for f, r, c, gf, gc in reversed(ps[-n_forma:])],
        }

    orden = sorted(res, key=lambda e: (-res[e]["pts"], -res[e]["dg"], -res[e]["gf"], res[e]["nombre"]))
    for pos, e in enumerate(orden, 1):
        res[e]["posicion"] = pos
    return res
