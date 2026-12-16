# Motor de picks en Python (Fase 1)

Carpeta `motor/`: el mismo modelo que `src/modelo.rs`, traducido a Python.

| Archivo | Qué hace |
|---|---|
| `motor/config.py` | Ajustes (rango de cuotas 1,55-1,90, valor mínimo y máximo, casas…) |
| `motor/datos.py` | Lee los CSV de football-data |
| `motor/equipos.py` | Nombres de equipos (OddsPapi → football-data → app) |
| `motor/modelo.py` | Medias de cada equipo y probabilidades (Poisson y binomial negativa) |
| `motor/apuestas.py` | Tipos de apuesta, sus textos, cómo se comprueban y el catálogo de OddsPapi |
| `motor/picks.py` | Elige la mejor apuesta de cada partido y crea "Por qué este pick" |
| `motor/numeros.py` | Sumas y redondeos hechos igual que en Rust |

## Pruebas

```
pip install -r requirements-dev.txt
python -m pytest -v
```

- `tests/test_paridad.py`: compara Python con Rust en 162 partidos y 644 apuestas.
  Los resultados de Rust están en `tests/datos/rust.json.gz` y se generan con:
  `cargo run --release --bin exportar_paridad -- tests/datos tests/datos/catalogo.json tests/datos/cuotas_partido.json rust.json`
  (antes hay que descomprimir los `.json.gz`).
- `tests/test_modelo.py`: reglas que nunca se pueden romper (no usar partidos del futuro,
  probabilidades entre 0 y 1, picks dentro del rango de cuotas, sin tiros…).

GitHub las ejecuta solas en cada `git push` (`.github/workflows/pruebas.yml`).

## Importante

El programa que publica los picks sigue siendo el de Rust. Python todavía no se usa
en producción: se activará en la Fase 2, cuando las pruebas lleven tiempo en verde.
