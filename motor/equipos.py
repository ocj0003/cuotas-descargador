"""Nombres de equipos: OddsPapi -> football-data -> nombre que ve el usuario."""

# Palabras clave (en orden: Espanyol antes que Barcelona, Atlético antes que Real Madrid)
EQUIPOS = [
    ("Espanol", ["espanyol", "espanol"]),
    ("Ath Madrid", ["atletico", "atletico madrid"]),
    ("Ath Bilbao", ["athletic"]),
    ("Real Madrid", ["real madrid"]),
    ("Barcelona", ["barcelona"]),
    ("Sociedad", ["sociedad"]),
    ("Betis", ["betis"]),
    ("Celta", ["celta"]),
    ("Vallecano", ["rayo", "vallecano"]),
    ("Santander", ["racing"]),
    ("La Coruna", ["coruna", "deportivo la"]),
    ("Alaves", ["alaves"]),
    ("Elche", ["elche"]),
    ("Getafe", ["getafe"]),
    ("Girona", ["girona"]),
    ("Levante", ["levante"]),
    ("Mallorca", ["mallorca"]),
    ("Osasuna", ["osasuna"]),
    ("Oviedo", ["oviedo"]),
    ("Sevilla", ["sevilla"]),
    ("Valencia", ["valencia"]),
    ("Villarreal", ["villarreal"]),
    ("Malaga", ["malaga"]),
    ("Las Palmas", ["las palmas"]),
]

# Nombre corto que se enseña en la app (football-data -> app)
NOMBRES_APP = {
    "Espanol": "Espanyol",
    "Ath Madrid": "Atlético de Madrid",
    "Ath Bilbao": "Athletic Club",
    "Real Madrid": "Real Madrid",
    "Barcelona": "Barcelona",
    "Sociedad": "Real Sociedad",
    "Betis": "Betis",
    "Celta": "Celta de Vigo",
    "Vallecano": "Rayo Vallecano",
    "Santander": "Racing de Santander",
    "La Coruna": "Deportivo",
    "Alaves": "Alavés",
    "Elche": "Elche",
    "Getafe": "Getafe",
    "Girona": "Girona",
    "Levante": "Levante",
    "Mallorca": "Mallorca",
    "Osasuna": "Osasuna",
    "Oviedo": "Real Oviedo",
    "Sevilla": "Sevilla",
    "Valencia": "Valencia",
    "Villarreal": "Villarreal",
    "Malaga": "Málaga",
    "Las Palmas": "Las Palmas",
}

_SIN_TILDES = str.maketrans("áàäéèëíìïóòöúùüñ", "aaaeeeiiiooouuun")


def normalizar(nombre: str) -> str:
    """Quita tildes y pasa a minúsculas."""
    return nombre.lower().translate(_SIN_TILDES)


def nombre_football_data(nombre_oddspapi: str):
    """Nombre de football-data de un equipo de OddsPapi (o None si no se conoce)."""
    n = normalizar(nombre_oddspapi)
    for fd, claves in EQUIPOS:
        if any(c in n for c in claves):
            return fd
    return None


def nombre_desde_fd(fd: str) -> str:
    return NOMBRES_APP.get(fd, fd)


def nombre_app(nombre_oddspapi: str) -> str:
    """'RC Deportivo de A Coruna' -> 'Deportivo'."""
    fd = nombre_football_data(nombre_oddspapi)
    return nombre_desde_fd(fd) if fd else nombre_oddspapi
