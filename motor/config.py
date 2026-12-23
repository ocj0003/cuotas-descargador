"""Ajustes del modelo. Son los mismos valores que en Rust (src/modelo.rs)."""

CUOTA_MIN = 1.50
CUOTA_MAX = 2.00
MAX_PICKS = 3

# Si una apuesta sale con más valor que esto, casi seguro es un error de datos
# (por ejemplo, la casa cuenta los tiros de otra forma). Se descarta.
VALOR_MAXIMO = 0.25

# Cambiar a True para volver a meter los tiros en los picks
TIROS_EN_PICKS = False

VIDA_MEDIA_DIAS = 150.0  # un partido de hace 150 días pesa la mitad
PESO_PREVIO = 6.0        # "partidos fantasma" con la media de la liga
PESO_TIROS = 0.5         # goles: 50 % reales y 50 % estimados por tiros a puerta
DIAS_HISTORIAL = 550     # usamos los partidos de los últimos ~18 meses
MINIMO_PARTIDOS = 100    # con menos historial no se hace previsión

# Casas que comparamos: (código en OddsPapi, nombre que ve el usuario)
CASAS = [("bet365.es", "bet365"), ("winamax.es", "Winamax"), ("betway.es", "Betway")]
