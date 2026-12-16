import type { Analisis, Partido, Pick } from '../src/datos/tipos';
import { cambiosDestacados, cuotaActualPick, movimientoDePartido, nombreResultado, puntosProbabilidad } from '../src/logica/movimientos';

const demo = require('../src/datos/demo.json') as { partidos: Partido[]; picks: Pick[]; analisis: Analisis };
const a = demo.analisis;
const antes = new Date('2026-12-16T18:00:00Z');

describe('cambios de cuota', () => {
  test('cada partido encuentra su movimiento', () => {
    for (const p of demo.partidos) expect(movimientoDePartido(a, p)).toBeDefined();
    expect(movimientoDePartido(null, demo.partidos[0])).toBeUndefined();
  });

  test('destacados: solo cambios grandes, del más importante al menos', () => {
    const c = cambiosDestacados(a, demo.partidos, antes);
    expect(c.length).toBeGreaterThan(0);
    for (const x of c) {
      expect(Math.abs(x.pct)).toBeGreaterThanOrEqual(5);
      expect(Math.abs(x.puntos)).toBeGreaterThanOrEqual(1.5);
    }
    const puntos = c.map((x) => Math.abs(x.puntos));
    expect(puntos).toEqual([...puntos].sort((p, q) => q - p));
    // Deportivo-Real Madrid: el 1 pasa de 8,5 a 9,5 (+11,8 %) pero solo cambia 1,2 puntos de probabilidad
    expect(c.find((x) => x.movimiento.local === 'Deportivo' && x.resultado === '1')).toBeUndefined();
  });

  test('los partidos ya empezados no salen', () => {
    expect(cambiosDestacados(a, demo.partidos, new Date('2027-01-01T00:00:00Z'))).toEqual([]);
  });

  test('puntos de probabilidad y nombres', () => {
    expect(puntosProbabilidad(2, 1.6)).toBeCloseTo(12.5);
    const m = movimientoDePartido(a, demo.partidos[0])!;
    expect(nombreResultado(m, '1')).toBe(`Gana ${m.local}`);
    expect(nombreResultado(m, 'X')).toBe('Empate');
  });

  test('cuota actual de un pick pendiente; de uno ya jugado, no', () => {
    const p = demo.picks.find((k) => k.texto === 'Osasuna o empate')!;
    const ahora = cuotaActualPick(a, p)!;
    expect(ahora.cuota).toBe(1.65);
    expect(ahora.pct).toBe(0);
    expect(cuotaActualPick(a, { ...p, cuota: 1.5 })!.pct).toBe(10);
    expect(cuotaActualPick(a, { ...p, estado: 'acierto' })).toBeUndefined();
    expect(cuotaActualPick(a, { ...p, texto: 'otro' })).toBeUndefined();
  });
});
