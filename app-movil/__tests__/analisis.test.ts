import { validarAnalisis } from '../src/datos/api';
import type { Analisis, FichaEquipo, Partido } from '../src/datos/tipos';
import { fichaEquipo, filasComparacion, indiceAtaque, indiceDefensa, prediccionDePartido } from '../src/logica/analisis';

const demo = require('../src/datos/demo.json') as { partidos: Partido[]; analisis: Analisis };
const a = demo.analisis;

describe('analisis.json', () => {
  test('la copia de demostración tiene la forma esperada', () => {
    expect(validarAnalisis(a)).toBe(a);
    expect(validarAnalisis({ partidos: [] })).toBeNull();
    expect(validarAnalisis(null)).toBeNull();
  });

  test('cada partido de cuotas encuentra su predicción y las probabilidades suman 100', () => {
    for (const p of demo.partidos) {
      const pr = prediccionDePartido(a, p);
      expect(pr).toBeDefined();
      expect((pr!.prob_local ?? 0) + (pr!.prob_empate ?? 0) + (pr!.prob_visitante ?? 0)).toBeCloseTo(100, 0);
    }
  });

  test('no se mezcla con otro partido de los mismos equipos en otra fecha', () => {
    const p = { ...demo.partidos[0], fecha: '2027-04-01T18:00:00Z' };
    expect(prediccionDePartido(a, p)).toBeUndefined();
    expect(prediccionDePartido(null, demo.partidos[0])).toBeUndefined();
  });

  test('fichas de equipos', () => {
    expect(fichaEquipo(a, 'Barcelona')?.nombre).toBe('Barcelona');
    expect(fichaEquipo(a, 'Equipo inventado')).toBeUndefined();
    expect(a.equipos.map((e) => e.posicion)).toEqual(a.equipos.map((_, i) => i + 1));
  });
});

describe('comparar equipos', () => {
  const base = a.equipos[0];
  const ficha = (extra: Partial<FichaEquipo>): FichaEquipo => ({ ...base, ...extra });

  test('el que tiene más puntos gana en puntos; el que encaja menos gana en goles en contra', () => {
    const x = ficha({ nombre: 'X', posicion: 1, pts: 30, gc_media: 0.8 });
    const y = ficha({ nombre: 'Y', posicion: 5, pts: 20, gc_media: 1.5 });
    const filas = Object.fromEntries(filasComparacion(x, y).map((f) => [f.etiqueta, f]));
    expect(filas['Posición'].mejor).toBe('a');
    expect(filas['Posición'].a).toBe('1º');
    expect(filas['Puntos'].mejor).toBe('a');
    expect(filas['Puntos'].cuotaA).toBeCloseTo(0.6);
    expect(filas['Goles en contra por partido'].mejor).toBe('a');
    expect(filas['Goles en contra por partido'].b).toBe('1,50');
  });

  test('más de 2,5 y "marcan los dos" no tienen ganador; iguales tampoco', () => {
    const x = ficha({ mas_2_5_pct: 70, ambos_marcan_pct: 60, pts: 10 });
    const y = ficha({ mas_2_5_pct: 30, ambos_marcan_pct: 20, pts: 10 });
    const filas = Object.fromEntries(filasComparacion(x, y).map((f) => [f.etiqueta, f]));
    expect(filas['Partidos con más de 2,5 goles'].mejor).toBeNull();
    expect(filas['Partidos en que marcan los dos'].mejor).toBeNull();
    expect(filas['Puntos'].mejor).toBeNull();
  });

  test('índices del modelo: 100 = media, defensa al revés (más es mejor)', () => {
    expect(indiceAtaque(ficha({ ataque: 1.25 }))).toBe(125);
    expect(indiceDefensa(ficha({ defensa: 0.8 }))).toBe(125);
    expect(indiceDefensa(ficha({ defensa: null }))).toBeNull();
    const filas = filasComparacion(ficha({ defensa: 0.8 }), ficha({ defensa: 1.25 }));
    expect(filas.find((f) => f.etiqueta.startsWith('Defensa'))?.mejor).toBe('a');
  });

  test('sin dato se enseña un guion y no hay barra', () => {
    const filas = filasComparacion(ficha({ ataque: null }), ficha({ ataque: 1.1 }));
    const f = filas.find((x) => x.etiqueta.startsWith('Ataque'))!;
    expect(f.a).toBe('–');
    expect(f.cuotaA).toBeNull();
    expect(f.mejor).toBeNull();
  });
});
