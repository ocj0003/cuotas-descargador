import type { Partido } from '../src/datos/tipos';
import { diaCorto, diaLargo } from '../src/logica/formato';
import { partidosPorDia } from '../src/logica/picks';

const p = (fecha: string, local: string): Partido => ({
  liga: 'LaLiga', fecha, local, visitante: 'X',
  mejor_local: { cuota: 2, casa: 'bet365' }, mejor_empate: { cuota: 3, casa: 'bet365' }, mejor_visitante: { cuota: 4, casa: 'bet365' },
  numero_casas: 3, suma_probabilidades: 1.05,
} as Partido);

test('nombres de día en español y hora de Madrid', () => {
  expect(diaCorto('2026-12-19T13:00:00Z')).toBe('Sáb 19');
  expect(diaLargo('2026-12-19T13:00:00Z')).toBe('Sábado 19');
  expect(diaCorto('2026-12-20T23:30:00Z')).toBe('Lun 21'); // 00:30 del lunes en Madrid
});

test('partidos agrupados por día y ordenados', () => {
  const dias = partidosPorDia([p('2026-12-20T15:15:00Z', 'C'), p('2026-12-19T20:00:00Z', 'B'), p('2026-12-19T13:00:00Z', 'A')]);
  expect(dias.map((d) => d.corto)).toEqual(['Sáb 19', 'Dom 20']);
  expect(dias[0].partidos.map((x) => x.local)).toEqual(['A', 'B']);
  expect(dias[1].largo).toBe('Domingo 20');
  expect(partidosPorDia([])).toEqual([]);
});
