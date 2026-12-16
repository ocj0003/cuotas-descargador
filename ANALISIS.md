# Análisis: probabilidades Dixon-Coles y fichas de equipos

`python -m analisis` genera **analisis.json**, que la app lee igual que `cuotas.json`.
Se ejecuta en "Actualizar cuotas" después del descargador y del publicador.

## Qué hay dentro

- **Probabilidades 1X2** de cada partido de `cuotas.json` con el modelo **Dixon-Coles**
  (el que salió más fiable para 1X2 en la validación de la Fase 1b), además de goles
  esperados, más de 2,5 goles, ambos marcan y los 3 resultados más probables.
- **Ficha de cada equipo** de la temporada: clasificación, forma (últimos 5),
  casa/fuera, porcentajes de partidos y fuerza de ataque y defensa del modelo.

## Reglas

- Los **picks no salen de aquí**: siguen saliendo del modelo actual (Rust / `motor/`),
  que fue el de mejor resultado en la validación.
- Mismos parámetros que en la validación (`xi = 0.0003`, 550 días, mínimo 100 partidos).
  La prueba `tests/test_analisis.py::test_igual_que_el_modelo_validado` comprueba que
  da exactamente lo mismo que `validacion/modelos_nuevos.py`.
- Solo usa partidos jugados **antes** del día en que se calcula.
- Datos: `validacion/datos/` (temporadas antiguas, fijas) + `estadisticas/` (las que
  actualiza el descargador).
- Si el análisis falla, las cuotas y los picks se guardan igual.

## Probarlo en tu ordenador

```
pip install -r requirements-analisis.txt
python -m analisis
```
