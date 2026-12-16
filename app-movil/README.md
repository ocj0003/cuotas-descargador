# CuotasApp · app móvil (Fase 3)

App en **React Native + Expo (SDK 58) + TypeScript** para iPhone y Android.
Solo **lee** datos: los picks, el historial y las estadísticas de Supabase, y los partidos y cuotas de `cuotas.json`.

## Pantallas

| Pantalla | Qué enseña |
|---|---|
| Inicio | Pick destacado, más picks de la jornada, próximos partidos y rendimiento |
| Partidos | Partidos de LaLiga por día, con la mejor cuota de cada resultado |
| Detalle de partido | Probabilidad según las cuotas (sin el margen de las casas), mejores cuotas y nuestro pick |
| Por qué este pick | Probabilidad del modelo frente a la de la casa, explicación, forma, últimos partidos y registro inalterable |
| Historial | Yield, acierto y beneficio reales, filtros (todos, ganados, perdidos, pendientes) y resultados por mercado |
| Ajustes | Cómo funciona, historial verificable, juego responsable y privacidad |

Además: pantalla de carga con el logo, aviso de +18 la primera vez y copia sin conexión de los últimos datos.

## Estructura

```
src/app/          pantallas (expo-router: cada archivo es una pantalla)
src/componentes/  piezas visuales (tarjetas, barras, distintivos, iconos…)
src/datos/        lectura de datos (api.ts), tipos y copia de demostración
src/logica/       reglas y formatos (con pruebas en __tests__/)
src/tema.ts       colores, tipografía y espacios de la marca
```

## Comprobar

```
npm install
npm run comprobar     # TypeScript + pruebas
```
