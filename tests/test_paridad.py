"""Paridad: el motor de Python debe calcular lo mismo que el de Rust, partido a partido.

Los datos de Rust se generan con:
  cargo run --release --bin exportar_paridad -- <carpeta_csv> catalogo.json cuotas_partido.json rust.json
"""
from datetime import date

import pytest

from motor import config
from motor.apuestas import comprobar, desde_json, texto_apuesta
from motor.equipos import nombre_app, nombre_football_data
from motor.modelo import ESTADISTICAS, prever
from motor.picks import mejor_apuesta

TOLERANCIA = 1e-12


def _iguales(a, b, ruta="pick"):
    """Compara dos JSON. Los números pueden diferir como mucho en TOLERANCIA."""
    if isinstance(a, dict) and isinstance(b, dict):
        assert set(a) == set(b), f"{ruta}: claves distintas {set(a) ^ set(b)}"
        for k in a:
            _iguales(a[k], b[k], f"{ruta}.{k}")
    elif isinstance(a, list) and isinstance(b, list):
        assert len(a) == len(b), f"{ruta}: longitudes distintas"
        for i, (x, y) in enumerate(zip(a, b)):
            _iguales(x, y, f"{ruta}[{i}]")
    elif isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool):
        assert abs(a - b) <= TOLERANCIA, f"{ruta}: {a} != {b}"
    else:
        assert a == b, f"{ruta}: {a!r} != {b!r}"


def test_lectura_csv(jugados, rust):
    assert len(jugados) == rust["partidos_leidos"]
    p = jugados[0]
    r = rust["primer_partido"]
    assert (str(p.fecha), p.local, p.goles_l, p.corners_v) == (r["fecha"], r["local"], r["goles_l"], r["corners_v"])


def test_catalogo(catalogo, rust):
    assert sum(len(v) for v in catalogo.values()) == rust["apuestas_catalogo"]


def test_textos(catalogo, rust):
    for clave, texto in rust["textos"].items():
        m, r = clave.split("-", 1)
        assert texto_apuesta(catalogo[m][r], "Sevilla", "Racing de Santander") == texto


def test_nombres(rust):
    for nombre, (fd, app) in rust["nombres"].items():
        assert nombre_football_data(nombre) == fd
        assert nombre_app(nombre) == app


def test_paridad_partido_a_partido(jugados, catalogo, cuotas_partido, rust):
    casas_api = cuotas_partido["bookmakerOdds"]
    max_diferencia = 0.0
    picks = 0
    for caso in rust["casos"]:
        dia = date.fromisoformat(caso["fecha"])
        prev = prever(jugados, caso["local"], caso["visitante"], dia)
        assert prev is not None

        # Lo que espera el modelo de cada equipo
        for est in ESTADISTICAS:
            esperado = caso["medias"][est.name]
            obtenido = prev.media(est)
            if esperado is None:
                assert obtenido is None
            else:
                for a, b in zip(obtenido, esperado):
                    max_diferencia = max(max_diferencia, abs(a - b))

        # La probabilidad de cada una de las apuestas del catálogo
        for clave, esperado in caso["probabilidades"].items():
            m, r = clave.split("-", 1)
            obtenido = prev.probabilidad(catalogo[m][r])
            if esperado is None:
                assert obtenido is None, clave
            else:
                max_diferencia = max(max_diferencia, abs(obtenido - esperado))

        # El pick elegido, con todo su detalle
        fecha = f"{caso['fecha']}T18:00:00.000Z"
        pick = mejor_apuesta(casas_api, config.CASAS, catalogo, prev, "id", fecha,
                             caso["local"], caso["visitante"], caso["local"], caso["visitante"], jugados, dia)
        _iguales(pick, caso["pick"], f"{caso['local']}-{caso['visitante']}")
        if pick:
            picks += 1
            partido = next(p for p in jugados if p.fecha == dia and p.local == caso["local"])
            assert comprobar(desde_json(pick["apuesta"]), partido) == caso["acierto"]

    assert max_diferencia <= TOLERANCIA, f"diferencia máxima {max_diferencia}"
    print(f"\n{len(rust['casos'])} partidos, {picks} picks iguales, diferencia máxima {max_diferencia:.2e}")
