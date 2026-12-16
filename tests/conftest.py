import gzip
import json
from pathlib import Path

import pytest

from motor.apuestas import traducir_catalogo
from motor.datos import leer_csv

DATOS = Path(__file__).parent / "datos"


def _json_gz(nombre):
    with gzip.open(DATOS / nombre, "rt", encoding="utf-8") as f:
        return json.load(f)


@pytest.fixture(scope="session")
def jugados():
    partidos = []
    for t in ["2526", "2627"]:
        partidos += leer_csv((DATOS / f"{t}.csv").read_text(encoding="utf-8"))
    return partidos


@pytest.fixture(scope="session")
def catalogo():
    return traducir_catalogo(_json_gz("catalogo.json.gz"))


@pytest.fixture(scope="session")
def cuotas_partido():
    return _json_gz("cuotas_partido.json.gz")


@pytest.fixture(scope="session")
def rust():
    """Resultados exportados por el programa de Rust (src/bin/exportar_paridad.rs)."""
    return _json_gz("rust.json.gz")
