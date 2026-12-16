"""Pruebas del seguimiento de cuotas (analisis/movimientos.py)."""
import copy

from analisis import movimientos as mov


def partido(local, visitante, c1, cx, c2, fecha="2026-12-19T17:30:00.000Z"):
    return {"fecha": fecha, "local": local, "visitante": visitante, "mejor_local": {"cuota": c1, "casa": "a"},
            "mejor_empate": {"cuota": cx, "casa": "b"}, "mejor_visitante": {"cuota": c2, "casa": "c"}}


def cuotas(t, partidos, picks=()):
    return {"actualizado": t, "partidos": list(partidos), "picks": list(picks)}


def pick(texto, cuota, casa="Betway"):
    return {"id_partido": "id1", "texto": texto, "fecha": "2026-12-19T17:30:00.000Z", "cuota": cuota, "casa": casa}


def test_primera_cuota_cambios_y_porcentaje():
    seg = mov.vacio()
    mov.actualizar(seg, cuotas("2026-12-15T10:00:00Z", [partido("Osasuna", "Villarreal", 3.0, 3.5, 2.2)]))
    mov.actualizar(seg, cuotas("2026-12-16T10:00:00Z", [partido("Osasuna", "Villarreal", 3.0, 3.5, 2.2)]))  # sin cambios
    mov.actualizar(seg, cuotas("2026-12-17T10:00:00Z", [partido("Osasuna", "Villarreal", 3.3, 3.5, 2.0)]))
    (m,) = mov.movimientos(seg, cuotas("x", [partido("Osasuna", "Villarreal", 3.3, 3.5, 2.0)]))["partidos"]
    assert m["primera"] == {"1": 3.0, "X": 3.5, "2": 2.2} and m["actual"] == {"1": 3.3, "X": 3.5, "2": 2.0}
    assert m["anterior"] == {"1": 3.0, "X": 3.5, "2": 2.2}
    assert m["cambio_pct"] == {"1": 10.0, "X": 0.0, "2": -9.1}
    assert m["cambios"] == 1 and m["actual_desde"] == "2026-12-17T10:00:00+00:00"


def test_el_mismo_cuotas_json_no_cambia_nada():
    c = cuotas("2026-12-15T10:00:00Z", [partido("Sevilla", "Betis", 1.5, 4.0, 6.0)], [pick("Sevilla gana", 1.5)])
    seg = mov.actualizar(mov.vacio(), c)
    antes = copy.deepcopy(seg)
    mov.actualizar(seg, c)
    mov.actualizar(seg, cuotas("2026-12-14T10:00:00Z", [partido("Sevilla", "Betis", 9, 9, 9)]))  # más antiguo
    assert seg == antes


def test_mismo_partido_aunque_cambie_como_se_escribe_el_nombre():
    seg = mov.vacio()
    mov.actualizar(seg, cuotas("2026-12-15T10:00:00Z", [partido("CA Osasuna", "Villarreal CF", 3.0, 3.5, 2.2)]))
    mov.actualizar(seg, cuotas("2026-12-16T10:00:00Z", [partido("Osasuna", "Villarreal", 3.1, 3.5, 2.2)]))
    assert len(seg["partidos"]) == 1
    assert len(seg["partidos"]["Osasuna|Villarreal|2026-12-19"]["tomas"]) == 2


def test_cuota_de_los_picks_solo_si_salen_en_la_ultima_actualizacion():
    seg = mov.vacio()
    mov.actualizar(seg, cuotas("2026-12-15T10:00:00Z", [], [pick("A", 1.65), pick("B", 1.8)]))
    mov.actualizar(seg, cuotas("2026-12-16T10:00:00Z", [], [pick("A", 1.58, "bet365")]))
    picks = mov.movimientos(seg, cuotas("x", []))["picks"]
    assert picks == {"id1|A": {"cuota": 1.58, "casa": "bet365"}}  # B ya no sale: no sabemos su cuota


def test_se_borran_los_partidos_ya_jugados():
    seg = mov.vacio()
    mov.actualizar(seg, cuotas("2026-12-15T10:00:00Z", [partido("Sevilla", "Betis", 1.5, 4, 6, "2026-12-16T20:00:00Z")]))
    mov.actualizar(seg, cuotas("2026-12-20T10:00:00Z", [partido("Getafe", "Elche", 2, 3, 4, "2026-12-21T20:00:00Z")]))
    assert list(seg["partidos"]) == ["Getafe|Elche|2026-12-21"]


def test_cuotas_raras_no_se_guardan():
    seg = mov.actualizar(mov.vacio(), cuotas("2026-12-15T10:00:00Z", [partido("Sevilla", "Betis", 0, 4, 6)]))
    assert seg["partidos"] == {}
