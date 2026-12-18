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


# ---------------------------------------------------------------------
#  Premier League (football-data E0). Igual que en src/modelo.rs
#  (una prueba comprueba que las dos tablas no se separan).
# ---------------------------------------------------------------------
EQUIPOS_PREMIER = [
    ("Man City", ["manchester city", "man city"]),
    ("Man United", ["manchester united", "manchester utd", "man united", "man utd"]),
    ("Sheffield United", ["sheffield united", "sheffield utd"]),
    ("Sheffield Weds", ["sheffield wednesday", "sheffield weds"]),
    ("West Ham", ["west ham"]),
    ("West Brom", ["west brom"]),
    ("Nott'm Forest", ["nottingham", "nott'm"]),
    ("Wolves", ["wolverhampton", "wolves"]),
    ("Tottenham", ["tottenham"]),
    ("Newcastle", ["newcastle"]),
    ("Brighton", ["brighton"]),
    ("Crystal Palace", ["crystal palace"]),
    ("Aston Villa", ["aston villa"]),
    ("Bristol City", ["bristol city"]),
    ("QPR", ["queens park", "qpr"]),
    ("Arsenal", ["arsenal"]),
    ("Bournemouth", ["bournemouth"]),
    ("Brentford", ["brentford"]),
    ("Burnley", ["burnley"]),
    ("Chelsea", ["chelsea"]),
    ("Coventry", ["coventry"]),
    ("Everton", ["everton"]),
    ("Fulham", ["fulham"]),
    ("Hull", ["hull city"]),
    ("Ipswich", ["ipswich"]),
    ("Leeds", ["leeds"]),
    ("Leicester", ["leicester"]),
    ("Liverpool", ["liverpool"]),
    ("Southampton", ["southampton"]),
    ("Sunderland", ["sunderland"]),
    ("Luton", ["luton"]),
    ("Norwich", ["norwich"]),
    ("Watford", ["watford"]),
    ("Middlesbrough", ["middlesbrough"]),
    ("Stoke", ["stoke"]),
    ("Swansea", ["swansea"]),
    ("Cardiff", ["cardiff"]),
    ("Millwall", ["millwall"]),
    ("Blackburn", ["blackburn"]),
    ("Derby", ["derby county"]),
    ("Preston", ["preston"]),
    ("Portsmouth", ["portsmouth"]),
    ("Wrexham", ["wrexham"]),
    ("Birmingham", ["birmingham"]),
    ("Charlton", ["charlton"]),
    ("Oxford", ["oxford"]),
]

NOMBRES_APP_PREMIER = {
    "Man City": "Manchester City",
    "Man United": "Manchester United",
    "Sheffield United": "Sheffield United",
    "Sheffield Weds": "Sheffield Wednesday",
    "West Ham": "West Ham",
    "West Brom": "West Brom",
    "Nott'm Forest": "Nottingham Forest",
    "Wolves": "Wolves",
    "Tottenham": "Tottenham",
    "Newcastle": "Newcastle",
    "Brighton": "Brighton",
    "Crystal Palace": "Crystal Palace",
    "Aston Villa": "Aston Villa",
    "Bristol City": "Bristol City",
    "QPR": "QPR",
    "Arsenal": "Arsenal",
    "Bournemouth": "Bournemouth",
    "Brentford": "Brentford",
    "Burnley": "Burnley",
    "Chelsea": "Chelsea",
    "Coventry": "Coventry",
    "Everton": "Everton",
    "Fulham": "Fulham",
    "Hull": "Hull City",
    "Ipswich": "Ipswich",
    "Leeds": "Leeds",
    "Leicester": "Leicester",
    "Liverpool": "Liverpool",
    "Southampton": "Southampton",
    "Sunderland": "Sunderland",
    "Luton": "Luton",
    "Norwich": "Norwich",
    "Watford": "Watford",
    "Middlesbrough": "Middlesbrough",
    "Stoke": "Stoke",
    "Swansea": "Swansea",
    "Cardiff": "Cardiff",
    "Millwall": "Millwall",
    "Blackburn": "Blackburn",
    "Derby": "Derby",
    "Preston": "Preston",
    "Portsmouth": "Portsmouth",
    "Wrexham": "Wrexham",
    "Birmingham": "Birmingham",
    "Charlton": "Charlton",
    "Oxford": "Oxford",
}

# Tablas de cada liga: código de football-data -> (palabras clave, nombres de la app)
TABLAS = {"SP1": (EQUIPOS, NOMBRES_APP), "E0": (EQUIPOS_PREMIER, NOMBRES_APP_PREMIER)}


def nombre_fd_liga(codigo: str, nombre_oddspapi: str):
    """Nombre de football-data según la liga ("SP1" = LaLiga, "E0" = Premier) o None."""
    if codigo not in TABLAS:
        return None
    n = normalizar(nombre_oddspapi)
    for fd, claves in TABLAS[codigo][0]:
        if any(c in n for c in claves):
            return fd
    return None


def nombre_desde_fd_liga(codigo: str, fd: str) -> str:
    """'Man City' -> 'Manchester City' (en la liga indicada)."""
    return TABLAS.get(codigo, ({}, {}))[1].get(fd, fd)


def fd_desde_app(codigo: str, nombre_app: str):
    """Del nombre que enseña la app al de football-data ('Manchester City' -> 'Man City')."""
    if codigo not in TABLAS:
        return None
    inverso = {app: fd for fd, app in TABLAS[codigo][1].items()}
    return inverso.get(nombre_app) or nombre_fd_liga(codigo, nombre_app)
