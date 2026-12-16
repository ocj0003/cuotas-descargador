"""Elegir la mejor apuesta de un partido y preparar los datos de "Por qué este pick"."""
import os
from datetime import date

from . import config
from .apuestas import (AmbosMarcan, Alcance, MasMenos, Resultado, a_json, categoria,
                       texto_apuesta)
from .datos import PartidoJugado
from .equipos import nombre_desde_fd
from .modelo import Estadistica, Prevision
from .numeros import como_rust, es, redondear


def _get(obj, clave):
    """Como el índice de serde_json en Rust: si no existe, devuelve None."""
    return obj.get(clave) if isinstance(obj, dict) else None


def _precio(v) -> float:
    return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else 0.0


def mejor_apuesta(casas_api, casas, catalogo, prevision: Prevision, id_partido: str, fecha: str,
                  local: str, visitante: str, local_fd: str, visitante_fd: str,
                  jugados: list[PartidoJugado], dia: date):
    """Recorre las cuotas de todas las casas y devuelve el pick con más valor (o None).

    El pick es un dict con la misma forma que el JSON que genera Rust.
    """
    # 1. Mejor cuota de cada apuesta entre todas las casas, y la cuota de cada casa
    mejores = {}  # clave -> (cuota, casa, apuesta)
    todas = {}    # clave -> [{"casa", "cuota"}]
    for codigo, nombre_casa in casas:
        casa = _get(casas_api, codigo)
        if casa is None or _get(casa, "suspended") is True:
            continue
        mercados = _get(casa, "markets")
        if not isinstance(mercados, dict):
            continue
        for id_mercado, mercado in mercados.items():
            resultados = catalogo.get(id_mercado)
            if not resultados:
                continue
            for id_resultado, apuesta in resultados.items():
                precio = _get(_get(_get(_get(mercado, "outcomes"), id_resultado), "players"), "0")
                if _get(precio, "active") is False:
                    continue
                cuota = _precio(_get(precio, "price"))
                clave = f"{id_mercado}-{id_resultado}"
                if cuota > 1.0:
                    todas.setdefault(clave, []).append({"casa": nombre_casa, "cuota": cuota})
                if cuota > mejores.get(clave, (0.0,))[0]:
                    mejores[clave] = (cuota, nombre_casa, apuesta)

    # 2. De las que están en el rango de cuota, la de más valor (siempre en el mismo orden)
    mejor, mejor_clave, mejor_valor = None, None, float("-inf")
    for clave in sorted(mejores):
        cuota, casa, apuesta = mejores[clave]
        if not (config.CUOTA_MIN <= cuota <= config.CUOTA_MAX):
            continue
        prob = prevision.probabilidad(apuesta)
        if prob is None:
            continue
        valor = prob * cuota - 1.0
        if os.environ.get("MOSTRAR_TODO") is not None:
            print(f"      {texto_apuesta(apuesta, local, visitante):<48} {cuota:.2f} ({casa:<7}) "
                  f"prob {prob * 100:5.1f} %  valor {valor * 100:+6.1f} %")
        minimo = apuesta.est.valor_minimo if isinstance(apuesta, MasMenos) else 0.03
        if valor < minimo or valor > config.VALOR_MAXIMO:
            continue
        # Los tiros no se usan para los picks hasta comprobar que las casas los cuentan igual
        if not config.TIROS_EN_PICKS and isinstance(apuesta, MasMenos) and apuesta.est is Estadistica.Tiros:
            continue
        if valor > mejor_valor:
            mejor_valor, mejor_clave = valor, clave
            mejor = {
                "id_partido": id_partido, "fecha": fecha,
                "local": local, "visitante": visitante,
                "local_fd": local_fd, "visitante_fd": visitante_fd,
                "texto": texto_apuesta(apuesta, local, visitante),
                "categoria": categoria(apuesta),
                "cuota": cuota, "casa": casa,
                "probabilidad": redondear(prob * 1000.0) / 10.0,
                "valor": redondear(valor * 1000.0) / 10.0,
                "apuesta": a_json(apuesta),
                "_apuesta": apuesta,
            }
    if mejor is None:
        return None

    # 3. Datos que explican el pick elegido
    cuotas = sorted(todas.get(mejor_clave, []), key=lambda c: -c["cuota"])
    apuesta = mejor.pop("_apuesta")
    mejor["detalle"] = crear_detalle(mejor, apuesta, prevision, jugados, local_fd, visitante_fd, dia, cuotas)
    return mejor


# ---------------------------------------------------------------------
#  Detalle del pick ("Por qué este pick")
# ---------------------------------------------------------------------

def ultimos(jugados, equipo: str, sitio, dia: date, n: int):
    """Últimos `n` partidos de un equipo antes de `dia` (el más reciente primero).
    sitio: True solo en casa, False solo fuera, None todos."""
    def vale(p):
        if sitio is True:
            return p.local == equipo
        if sitio is False:
            return p.visitante == equipo
        return p.local == equipo or p.visitante == equipo
    lista = [p for p in jugados if p.fecha < dia and vale(p)]
    lista.sort(key=lambda p: p.fecha, reverse=True)
    return lista[:n]


def resultado_de(p: PartidoJugado, equipo: str) -> str:
    """'V', 'E' o 'D' visto desde el equipo."""
    mios, suyos = (p.goles_l, p.goles_v) if p.local == equipo else (p.goles_v, p.goles_l)
    return "V" if mios > suyos else "E" if mios == suyos else "D"


_ETIQUETAS = {
    Estadistica.Goles: ("goles marcados", "goles encajados"),
    Estadistica.Corners: ("córners a favor", "córners en contra"),
    Estadistica.Amarillas: ("amarillas propias", "amarillas del rival"),
    Estadistica.Tiros: ("tiros hechos", "tiros recibidos"),
    Estadistica.Paradas: ("paradas de su portero", "paradas del portero rival"),
}


def crear_detalle(pick, apuesta, prevision, jugados, local_fd, visitante_fd, dia, cuotas):
    local, visitante = pick["local"], pick["visitante"]
    a_favor_local = lambda l, v: l
    en_contra_local = lambda l, v: v
    suma_ = lambda l, v: l + v

    # Qué estadística mirar y qué dato enseñar de cada partido reciente
    if isinstance(apuesta, MasMenos):
        est = apuesta.est
        favor, contra = _ETIQUETAS[est]
        if apuesta.alcance is Alcance.Local:
            etiqueta_l, etiqueta_v, dato_l, dato_v = favor, contra, a_favor_local, a_favor_local
        elif apuesta.alcance is Alcance.Visitante:
            etiqueta_l, etiqueta_v, dato_l, dato_v = contra, favor, en_contra_local, en_contra_local
        else:
            t = f"{est.nombre} en el partido"
            etiqueta_l, etiqueta_v, dato_l, dato_v = t, t, suma_, suma_
    else:
        est = Estadistica.Goles
        etiqueta_l, etiqueta_v, dato_l, dato_v = "goles marcados", "goles marcados", a_favor_local, en_contra_local

    def filas(lista, equipo, en_casa, dato):
        res = []
        for p in lista:
            l, v = est.valores(p, 0.0, False)
            res.append({
                "fecha": p.fecha.strftime("%d/%m"),
                "rival": nombre_desde_fd(p.visitante if en_casa else p.local),
                "marcador": f"{como_rust(p.goles_l)}-{como_rust(p.goles_v)}",
                "resultado": resultado_de(p, equipo),
                "dato": dato(l, v),
            })
        return res

    ultimos_local = filas(ultimos(jugados, local_fd, True, dia, 5), local_fd, True, dato_l)
    ultimos_visitante = filas(ultimos(jugados, visitante_fd, False, dia, 5), visitante_fd, False, dato_v)

    def forma(equipo):
        return "".join(resultado_de(p, equipo) for p in reversed(ultimos(jugados, equipo, None, dia, 5)))

    esp_l, esp_v = prevision.media(est) or (0.0, 0.0)
    prob = pick["probabilidad"]
    prob_casa = 100.0 / pick["cuota"]

    if isinstance(apuesta, MasMenos):
        al = apuesta.alcance
        if al is Alcance.Total:
            esperado, quien = esp_l + esp_v, "entre los dos equipos"
        elif al is Alcance.Local and est is Estadistica.Paradas:
            esperado, quien = esp_l, f"del portero del {local}"
        elif al is Alcance.Visitante and est is Estadistica.Paradas:
            esperado, quien = esp_v, f"del portero del {visitante}"
        elif al is Alcance.Local:
            esperado, quien = esp_l, f"del {local}"
        else:
            esperado, quien = esp_v, f"del {visitante}"
        explicacion = (f"El modelo espera {es(esperado, 1)} {est.nombre} {quien}. La línea es {es(apuesta.linea, 1)}, "
                       f"así que calcula un {es(prob, 1)} % de que haya {'más' if apuesta.mas else 'menos'} "
                       f"de {es(apuesta.linea, 1)}.")
    else:
        def p(r):
            return (prevision.probabilidad(Resultado(r)) or 0.0) * 100.0
        explicacion = (f"Goles esperados: {local} {es(esp_l, 1)} - {es(esp_v, 1)} {visitante}. Con eso, el modelo da: "
                       f"gana {local} {es(p('1'), 1)} %, empate {es(p('X'), 1)} %, gana {visitante} {es(p('2'), 1)} %.")
        if isinstance(apuesta, AmbosMarcan):
            ambos = (prevision.probabilidad(AmbosMarcan(True)) or 0.0) * 100.0
            explicacion += f" Que marquen los dos: {es(ambos, 1)} %."
    explicacion += (f" La cuota {es(pick['cuota'], 2)} de {pick['casa']} equivale a un {es(prob_casa, 1)} %: "
                    f"es lo que cree la casa. El modelo le da un {es(prob, 1)} %, por eso el pick tiene un valor "
                    f"de +{es(pick['valor'], 1)} %.")

    return {
        "explicacion": explicacion,
        "prob_casa": redondear(prob_casa * 10.0) / 10.0,
        "estadistica": est.nombre,
        "esperado_local": redondear(esp_l * 100.0) / 100.0,
        "esperado_visitante": redondear(esp_v * 100.0) / 100.0,
        "cuotas": cuotas,
        "forma_local": forma(local_fd),
        "forma_visitante": forma(visitante_fd),
        "titulo_local": f"{local} en casa",
        "titulo_visitante": f"{visitante} fuera",
        "etiqueta_local": etiqueta_l,
        "etiqueta_visitante": etiqueta_v,
        "ultimos_local": ultimos_local,
        "ultimos_visitante": ultimos_visitante,
    }
