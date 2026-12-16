"""Partidos jugados (CSV de football-data.co.uk)."""
from dataclasses import dataclass
from datetime import date, datetime

COLUMNAS = ["FTHG", "FTAG", "HS", "AS", "HST", "AST", "HC", "AC", "HY", "AY"]


@dataclass(frozen=True, slots=True)
class PartidoJugado:
    fecha: date
    local: str
    visitante: str
    goles_l: float
    goles_v: float
    tiros_l: float
    tiros_v: float
    tiros_puerta_l: float
    tiros_puerta_v: float
    corners_l: float
    corners_v: float
    amarillas_l: float
    amarillas_v: float


def _numero(texto: str):
    texto = texto.strip()
    if not texto or "_" in texto:
        return None
    try:
        return float(texto)
    except ValueError:
        return None


def _fecha(texto: str):
    try:
        return datetime.strptime(texto.strip(), "%d/%m/%Y").date()
    except ValueError:
        return None


def leer_csv(texto: str) -> list[PartidoJugado]:
    """Lee un CSV de football-data. Los partidos con algún dato vacío no se usan."""
    texto = texto.removeprefix("﻿")  # quita el BOM si lo hay
    lineas = texto.split("\n")
    if lineas and lineas[-1] == "":
        lineas.pop()
    lineas = [l.removesuffix("\r") for l in lineas]
    if not lineas:
        return []

    columnas = lineas[0].split(",")

    def pos(nombre):
        for i, c in enumerate(columnas):
            if c.strip() == nombre:
                return i
        return None

    c_fecha, c_l, c_v = pos("Date"), pos("HomeTeam"), pos("AwayTeam")
    if c_fecha is None or c_l is None or c_v is None:
        return []
    pos_num = [pos(n) for n in COLUMNAS]

    partidos = []
    for linea in lineas[1:]:
        campos = linea.split(",")
        fecha = _fecha(campos[c_fecha]) if c_fecha < len(campos) else None
        if fecha is None:
            continue
        valores = []
        for p in pos_num:
            v = _numero(campos[p]) if p is not None and p < len(campos) else None
            if v is None:
                break
            valores.append(v)
        if len(valores) != len(COLUMNAS):
            continue
        partidos.append(PartidoJugado(fecha, campos[c_l].strip(), campos[c_v].strip(), *valores))
    return partidos
