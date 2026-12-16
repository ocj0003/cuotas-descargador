# Fase 1b · ¿Hay un modelo mejor que el actual?

**Fecha:** 16/12/2026 · **Datos:** LaLiga 2022/23 a 2026/27 (football-data.co.uk) · **Prueba:** 922 partidos que ningún modelo vio al ajustarse

## Conclusión

1. **Dixon-Coles predice mejor quién gana (1X2)** que el modelo actual, y la mejora es real: sale en las tres temporadas de prueba y el intervalo del 95 % no toca el cero.
2. **Pero no da mejores picks.** Al usarlo para buscar apuestas con valor, se fía demasiado de sí mismo (dice 65,5 % de media y acierta el 56 %) y sus picks pierden un 4,1 %.
3. **El modelo actual tiene el mejor ROI (+7,1 %), pero no está demostrado:** su intervalo va de −13,5 % a +28,3 %. Con 69 picks no se puede distinguir de la suerte.
4. **Ningún modelo supera al mercado.** Las probabilidades de bet365 y Pinnacle son más precisas que las de cualquiera de nuestros modelos. El "valor" que encontramos es, en buena parte, ruido.
5. **Elo y la regresión logística no aportan nada** y se descartan.

**Recomendación:** no cambiar todavía el modelo de los picks. Ver la sección *Decisión propuesta*.

## Método

| Temporadas | Para qué se usan |
|---|---|
| 2022/23 | Calentamiento (Elo empieza de cero, primeros historiales) |
| 2023/24 | **Validación:** se eligen los parámetros de cada modelo |
| 2024/25, 2025/26, 2026/27 (hasta el 14/12) | **Prueba:** nada de estos partidos se usa para ajustar |

- Cada predicción usa solo partidos jugados **antes** de ese partido (el modelo actual) o de esa jornada (Dixon-Coles).
- El modelo "Actual" es exactamente el motor de producción (`motor/`, idéntico al de Rust).
- Parámetros elegidos en validación: Dixon-Coles con xi = 0,0003 (pesos por antigüedad dentro de 550 días) y Elo con K = 3. Los valores probados y sus resultados están en `validacion/analisis.py`.
- **Log-loss:** cuánto "se equivoca" la probabilidad que dio el modelo con lo que pasó. Más bajo = mejor. **Calibración (ECE):** diferencia media entre la probabilidad dicha y la frecuencia real.
- Los intervalos del 95 % salen de remuestrear partidos (bootstrap, 4.000 repeticiones).

## Resultados

### 1. Precisión de las probabilidades

![Log-loss 1X2](logloss.png)

| Modelo | Log-loss 1X2 | Brier 1X2 | Calibración 1X2 | Log-loss más/menos 2,5 |
|---|---|---|---|---|
| Actual (Poisson + forma) | 0,995 | 0,592 | 0,027 | **0,673** |
| **Dixon-Coles** | **0,977** | **0,580** | 0,031 | 0,675 |
| Elo | 0,998 | 0,583 | 0,038 | — |
| Regresión logística (Elo + DC) | 0,989 | 0,581 | 0,038 | 0,672 |
| *Mercado: bet365* | *0,954* | *0,565* | *0,018* | *0,662* |
| *Mercado: Pinnacle al cierre (568 partidos)* | *0,947* | *0,560* | *0,023* | *0,661* |

Diferencia con el modelo actual (negativo = mejor que el actual), con su intervalo del 95 %:

| Modelo | Mercado | Diferencia | Intervalo 95 % | ¿Mejora real? |
|---|---|---|---|---|
| Dixon-Coles | 1X2 | −0,018 | −0,031 a −0,005 | **Sí** |
| Dixon-Coles | Más/menos 2,5 | +0,003 | −0,010 a +0,015 | No |
| Elo | 1X2 | +0,004 | −0,027 a +0,035 | No |
| Regresión logística | 1X2 | −0,006 | −0,031 a +0,021 | No |
| Regresión logística | Más/menos 2,5 | −0,001 | −0,008 a +0,007 | No |

Por temporada (log-loss 1X2), Dixon-Coles gana al actual en las tres: 0,975 frente a 1,001 (2024/25), 0,982 frente a 0,987 (2025/26) y 0,969 frente a 1,000 (2026/27).

### 2. Calibración

![Calibración 1X2](calibracion.png)

El modelo actual es **demasiado prudente con los favoritos**: cuando dice 64 %, el favorito gana el 84 % de las veces. Dixon-Coles y el mercado están mucho más cerca de la diagonal.

### 3. Picks con las reglas de la app

Mismas reglas que la app: cuota de bet365 entre 1,55 y 1,90, valor entre 3 % y 25 %, una apuesta por partido y como mucho 3 por jornada, ordenadas por probabilidad. Mercados: 1X2 y más/menos 2,5 goles (Elo solo 1X2).

![ROI de los picks](roi.png)

| Modelo | Picks | Acierto | Probabilidad media que decía | Beneficio | ROI | Intervalo 95 % |
|---|---|---|---|---|---|---|
| Actual | 69 | 60,9 % | 61,0 % | +4,92 u | **+7,1 %** | −13,5 % a +28,3 % |
| Dixon-Coles | 175 | 56,0 % | 65,5 % | −7,25 u | −4,1 % | −17,0 % a +8,5 % |
| Elo | 104 | 51,0 % | 67,7 % | −15,36 u | −14,8 % | −31,2 % a +1,4 % |
| Regresión logística | 154 | 53,2 % | 65,3 % | −14,21 u | −9,2 % | −22,7 % a +4,2 % |
| *Apostar a todo lo que esté entre 1,55 y 1,90* | *797* | | | | *−5,0 %* | |

Lo importante de esta tabla:
- Los picks del modelo actual **dicen la verdad**: decía 61,0 % y acertó el 60,9 %. Los de los otros modelos prometen más de lo que aciertan.
- Dixon-Coles encuentra "valor" en muchos más partidos (175), justo donde se aleja del mercado, y ahí es donde más se equivoca.
- Con tan pocos picks, **ningún ROI es fiable**. Para estar seguros harían falta varios cientos de picks.

## Decisión propuesta

| Qué | Propuesta | Por qué |
|---|---|---|
| Modelo de los picks | **Mantener el actual** | Es el único cuyos picks aciertan lo que prometen. Cambiarlo empeoró el ROI en la prueba |
| Probabilidades 1X2 que se enseñan en la app | **Usar Dixon-Coles** (en la app nueva) | Son más precisas y están mejor calibradas con los favoritos |
| Elo y regresión logística | **Descartar** | No mejoran nada |
| Cómo se presenta la app | **Sin prometer ganancias** | Ningún modelo supera al mercado y el ROI no está demostrado |

## Limitaciones

- Solo se han podido validar **1X2 y más/menos 2,5 goles**, porque son los únicos mercados con cuotas históricas gratis. Los picks de córners, tarjetas y paradas **no se pueden validar con el pasado**: solo el historial real de la app dirá si funcionan.
- 2026/27 está a medias (162 partidos) y Pinnacle no tiene cuotas de esta temporada.
- Se usan las cuotas de bet365 publicadas antes del partido (no las de cierre), igual que la app.

## Siguientes pasos

1. Llevar el **historial real** del mes gratis: es la única prueba válida para córners, tarjetas y paradas.
2. Probar en una Fase 1c la **mezcla con el mercado** (por ejemplo, 50 % modelo y 50 % cuota de Pinnacle), que es la técnica habitual para que un modelo deje de "fiarse demasiado". Se validaría igual que aquí, antes de tocar producción.

## Cómo repetir esta prueba

```
pip install -r validacion/requirements-validacion.txt
cd validacion
python evaluar.py        # genera las predicciones de todos los modelos
python analisis.py       # elección de parámetros con 2023/24
python prueba_final.py   # resultados de las 3 temporadas de prueba
python graficos.py       # gráficos de este informe
```
