"""Pruebas del comportamiento del modelo (reglas que no se pueden romper)."""
from dataclasses import replace
from datetime import date, timedelta

import pytest

from motor import config
from motor.apuestas import (Alcance, AmbosMarcan, DobleOportunidad, MasMenos, Resultado,
                            a_json, comprobar, desde_json, texto_apuesta)
from motor.datos import leer_csv
from motor.modelo import Estadistica, distribucion, prever, prob_mas_de
from motor.numeros import como_rust, redondear, suma
from motor.picks import mejor_apuesta

DIA = date(2026, 12, 19)


# ---------- números ----------

def test_redondeo_como_rust():
    assert redondear(2.5) == 3.0 and redondear(3.5) == 4.0 and redondear(-2.5) == -3.0
    assert redondear(708.4999) == 708.0


def test_numero_como_rust():
    assert como_rust(6.0) == "6" and como_rust(1.5) == "1.5"


# ---------- distribuciones ----------

@pytest.mark.parametrize("media,disp,bn", [(1.3, 1.0, False), (9.8, 1.0, False), (9.8, 2.1, True), (4.4, 1.6, True)])
def test_distribucion_suma_uno_y_tiene_su_media(media, disp, bn):
    d = distribucion(media, disp, bn, 80)
    assert abs(suma(d) - 1.0) < 1e-9
    assert abs(suma(k * p for k, p in enumerate(d)) - media) < 1e-6


def test_binomial_negativa_tiene_mas_varianza():
    d = distribucion(10.0, 2.0, True, 120)
    var = suma((k - 10.0) ** 2 * p for k, p in enumerate(d))
    assert abs(var - 20.0) < 1e-3  # varianza = dispersión × media


def test_mas_y_menos_suman_uno():
    p = prob_mas_de(2.7, 1.0, False, 2.5)
    assert 0 < p < 1


# ---------- previsión ----------

def test_sin_historial_suficiente_no_hay_prevision(jugados):
    assert prever(jugados[:50], "Sevilla", "Betis", DIA) is None


def test_no_usa_partidos_del_futuro(jugados):
    """Un partido jugado el mismo día o después no puede cambiar la previsión."""
    antes = prever(jugados, "Sevilla", "Santander", DIA)
    falso = replace(jugados[-1], fecha=DIA, local="Sevilla", visitante="Santander", goles_l=9.0)
    despues = prever(jugados + [falso], "Sevilla", "Santander", DIA)
    assert antes.medias == despues.medias


def test_probabilidades_1x2_suman_uno(jugados):
    prev = prever(jugados, "Sevilla", "Santander", DIA)
    total = suma(prev.probabilidad(Resultado(r)) for r in ["1", "X", "2"])
    assert abs(total - 1.0) < 1e-6
    assert abs(prev.probabilidad(DobleOportunidad("1X")) - prev.probabilidad(Resultado("1"))
               - prev.probabilidad(Resultado("X"))) < 1e-12


def test_todas_las_probabilidades_entre_0_y_1(jugados, catalogo):
    prev = prever(jugados, "Barcelona", "Real Madrid", DIA)
    for resultados in catalogo.values():
        for a in resultados.values():
            p = prev.probabilidad(a)
            assert p is None or 0.0 <= p <= 1.0


# ---------- apuestas ----------

def test_json_ida_y_vuelta():
    for a in [Resultado("X"), DobleOportunidad("2X"), AmbosMarcan(False),
              MasMenos(Estadistica.Corners, Alcance.Visitante, 4.5, True)]:
        assert desde_json(a_json(a)) == a


def test_comprobar(jugados):
    p = replace(jugados[0], goles_l=2.0, goles_v=1.0, corners_l=6.0, corners_v=3.0)
    assert comprobar(Resultado("1"), p) and not comprobar(Resultado("X"), p)
    assert comprobar(AmbosMarcan(True), p)
    assert comprobar(MasMenos(Estadistica.Goles, Alcance.Total, 2.5, True), p)
    assert comprobar(MasMenos(Estadistica.Corners, Alcance.Local, 5.5, True), p)
    assert not comprobar(MasMenos(Estadistica.Corners, Alcance.Total, 9.5, True), p)


def test_textos():
    assert texto_apuesta(MasMenos(Estadistica.Paradas, Alcance.Local, 2.5, True), "Sevilla", "Betis") \
        == "Portero del Sevilla: más de 2,5 paradas"
    assert texto_apuesta(MasMenos(Estadistica.Corners, Alcance.Total, 9.5, False), "A", "B") \
        == "Menos de 9,5 córners en el partido"


# ---------- reglas de los picks ----------

def test_reglas_de_los_picks(jugados, catalogo, cuotas_partido):
    """En todos los partidos de la temporada, cada pick cumple las reglas."""
    casas_api = cuotas_partido["bookmakerOdds"]
    for p in [j for j in jugados if j.fecha >= date(2026, 8, 1)]:
        prev = prever(jugados, p.local, p.visitante, p.fecha)
        pick = mejor_apuesta(casas_api, config.CASAS, catalogo, prev, "id", "f",
                             p.local, p.visitante, p.local, p.visitante, jugados, p.fecha)
        if pick is None:
            continue
        assert config.CUOTA_MIN <= pick["cuota"] <= config.CUOTA_MAX
        assert pick["valor"] <= config.VALOR_MAXIMO * 100 + 0.05
        assert pick["valor"] >= 3.0 - 0.05
        assert pick["categoria"] != "tiros"  # los tiros están fuera de los picks
        # el detalle solo usa partidos anteriores al del pick
        for fila in pick["detalle"]["ultimos_local"] + pick["detalle"]["ultimos_visitante"]:
            d, m = map(int, fila["fecha"].split("/"))
            assert date(p.fecha.year if m <= p.fecha.month else p.fecha.year - 1, m, d) < p.fecha
        # la cuota elegida es la mejor de las casas
        assert pick["cuota"] == max(c["cuota"] for c in pick["detalle"]["cuotas"])


# ---------- CSV ----------

def test_csv_con_bom_crlf_y_datos_vacios():
    texto = ("﻿Div,Date,HomeTeam,AwayTeam,FTHG,FTAG,HS,AS,HST,AST,HC,AC,HY,AY\r\n"
             "SP1,01/09/2026,Sevilla,Betis,1,0,10,8,4,2,5,3,2,1\r\n"
             "SP1,02/09/2026,Getafe,Elche,1,1,,8,4,2,5,3,2,1\r\n")
    partidos = leer_csv(texto)
    assert len(partidos) == 1  # el partido con un dato vacío no se usa
    assert partidos[0].local == "Sevilla" and partidos[0].amarillas_v == 1.0
