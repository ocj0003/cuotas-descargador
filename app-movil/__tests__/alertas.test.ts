import type { Datos } from '../src/datos/tipos';
import { calcularAlertas, leerPrefs, PREFS_INICIALES } from '../src/logica/alertas';
import { cuando } from '../src/logica/formato';

const demo = require('../src/datos/demo.json') as Datos;
const ahora = new Date('2026-12-17T10:00:00Z');

describe('alertas', () => {
  test('con las preferencias de siempre: picks y cambios de más del 10 %', () => {
    const a = calcularAlertas(demo, PREFS_INICIALES, ahora);
    expect(a.filter((x) => x.tipo === 'pick')).toHaveLength(3);
    expect(a.every((x) => x.tipo !== 'favorito')).toBe(true);
    const cambios = a.filter((x) => x.tipo === 'cambio');
    expect(cambios.length).toBeGreaterThan(0);
    expect(cambios.every((x) => /\(. (1\d|[2-9]\d),\d %\)$/.test(x.detalle))).toBe(true); // 10 % o más
    const fechas = a.map((x) => x.fecha);
    expect(fechas).toEqual([...fechas].sort());
  });

  test('bajar el umbral al 5 % da más cambios; apagarlos, ninguno', () => {
    const con10 = calcularAlertas(demo, PREFS_INICIALES, ahora).filter((x) => x.tipo === 'cambio').length;
    const con5 = calcularAlertas(demo, { ...PREFS_INICIALES, umbral: 5 }, ahora).filter((x) => x.tipo === 'cambio').length;
    expect(con5).toBeGreaterThan(con10);
    expect(calcularAlertas(demo, { ...PREFS_INICIALES, cambios: false, picks: false }, ahora)).toEqual([]);
  });

  test('equipos favoritos: sus próximos partidos', () => {
    const a = calcularAlertas(demo, { ...PREFS_INICIALES, cambios: false, picks: false, favoritos: ['Barcelona', 'Osasuna'] }, ahora);
    expect(a.map((x) => `${x.local}-${x.visitante}`).sort()).toEqual(['Barcelona-Real Sociedad', 'Osasuna-Villarreal']);
    expect(a[0].detalle).toMatch(/^Juega /);
    expect(a[0].ruta).toMatch(/^\/partido\//);
  });

  test('los partidos ya empezados no dan alertas', () => {
    expect(calcularAlertas(demo, { ...PREFS_INICIALES, favoritos: ['Barcelona'] }, new Date('2027-01-01T00:00:00Z'))).toEqual([]);
  });

  test('preferencias guardadas rotas o antiguas se arreglan', () => {
    expect(leerPrefs(null)).toEqual(PREFS_INICIALES);
    expect(leerPrefs({ cambios: false, umbral: 7, favoritos: ['Betis', 3] })).toEqual({ ...PREFS_INICIALES, cambios: false, favoritos: ['Betis'] });
  });

  test('cuándo: hoy, mañana u otro día (hora de España)', () => {
    expect(cuando('2026-12-17T20:00:00Z', ahora)).toBe('Hoy · 21:00');
    expect(cuando('2026-12-18T13:00:00Z', ahora)).toBe('Mañana · 14:00');
    expect(cuando('2026-12-19T13:00:00Z', ahora)).toBe('sáb 19 dic · 14:00');
  });
});

test('un partido favorito que ya tiene pick no sale dos veces', () => {
  const a = calcularAlertas(demo, { ...PREFS_INICIALES, cambios: false, favoritos: ['Osasuna'] }, ahora);
  expect(a.filter((x) => x.local === 'Osasuna').map((x) => x.tipo)).toEqual(['pick']);
});
