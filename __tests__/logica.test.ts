import { abreviatura, conSigno, cuota, diaMadrid, fechaPartido, porcentaje } from '../src/logica/formato';
import { filtrarHistorial, idPartido, pickDePartido, pickDestacado, picksDeLaJornada, probabilidadesMercado, proximosPartidos } from '../src/logica/picks';
import type { Partido, Pick } from '../src/datos/tipos';

const demo = require('../src/datos/demo.json') as { picks: Pick[]; partidos: Partido[] };

function pick(id: number, fecha: string, extra: Partial<Pick> = {}): Pick {
  return { ...demo.picks[0], id, fecha_partido: fecha, ...extra };
}

describe('formatos en español', () => {
  test('números, cuotas y porcentajes con coma', () => {
    expect(cuota(1.571)).toBe('1,57');
    expect(porcentaje(70.8)).toBe('70,8 %');
    expect(conSigno(11.2, 1, ' %')).toBe('+11,2 %');
    expect(conSigno(-1, 2, ' u')).toBe('−1,00 u');
    expect(porcentaje(null)).toBe('–');
  });

  test('fechas en hora de España (13:00 UTC en invierno = 14:00)', () => {
    expect(fechaPartido('2026-12-19T13:00:00Z')).toBe('sáb 19 dic · 14:00');
    expect(diaMadrid('2026-12-19T23:30:00Z')).toBe('2026-12-20'); // ya es domingo en Madrid
  });

  test('abreviaturas de equipos', () => {
    expect(abreviatura('Racing de Santander')).toBe('RAC');
    expect(abreviatura('Real Sociedad')).toBe('RSO');
    expect(abreviatura('Equipo Nuevo')).toBe('EQU');
  });
});

describe('picks de la jornada', () => {
  const ahora = new Date('2026-12-19T12:00:00Z');
  const lista = [
    pick(1, '2026-12-19T13:00:00Z', { probabilidad: 70.8 }),
    pick(2, '2026-12-19T20:00:00Z', { probabilidad: 75.0 }),
    pick(3, '2026-12-18T20:00:00Z', { probabilidad: 90.0 }),               // ya jugado hace más de 3 horas
    pick(4, '2026-12-19T19:00:00Z', { probabilidad: 99.0, estado: 'acierto' }), // ya tiene resultado
  ];

  test('solo los pendientes que no se han jugado, ordenados por hora', () => {
    expect(picksDeLaJornada(lista, ahora).map((p) => p.id)).toEqual([1, 2]);
  });

  test('el destacado es el de más probabilidad', () => {
    expect(pickDestacado(picksDeLaJornada(lista, ahora))?.id).toBe(2);
    expect(pickDestacado([])).toBeNull();
  });

  test('filtros del historial', () => {
    expect(filtrarHistorial(lista, 'ganados').map((p) => p.id)).toEqual([4]);
    expect(filtrarHistorial(lista, 'pendientes')).toHaveLength(3);
    expect(filtrarHistorial(lista, 'todos')[0].id).toBe(2); // el más reciente primero
  });
});

describe('partidos', () => {
  const partido = demo.partidos.find((p) => p.local === 'Sevilla')!;

  test('probabilidades del mercado sin margen suman 100 %', () => {
    const p = probabilidadesMercado(partido)!;
    expect(p.local + p.empate + p.visitante).toBeCloseTo(100, 6);
    expect(p.local).toBeCloseTo(63.0, 1);
    expect(p.margen).toBeCloseTo(5.9, 1);
  });

  test('sin cuotas no hay probabilidades', () => {
    expect(probabilidadesMercado({ ...partido, mejor_empate: { cuota: 0, casa: '' } })).toBeNull();
  });

  test('cada partido encuentra su pick', () => {
    expect(pickDePartido(partido, demo.picks)?.texto).toBe('Sevilla: menos de 2,5 goles');
    const sinPick = demo.partidos.find((p) => p.local === 'Valencia')!;
    expect(pickDePartido(sinPick, demo.picks)).toBeUndefined();
  });

  test('próximos partidos ordenados y sin los ya empezados', () => {
    const lista = proximosPartidos(demo.partidos, new Date('2026-12-19T14:00:00Z'));
    expect(lista.find((p) => p.local === 'Sevilla')).toBeUndefined();
    expect(lista.map((p) => p.fecha)).toEqual([...lista.map((p) => p.fecha)].sort());
    expect(idPartido(partido)).toContain('Sevilla');
  });
});

describe('colores de los equipos', () => {
  const { coloresEquipo } = require('../src/logica/formato');
  test('cada equipo tiene sus dos colores y uno desconocido, unos grises', () => {
    expect(coloresEquipo('Barcelona')).toEqual(['#A50044', '#2F6FD6']);
    expect(coloresEquipo('Equipo Nuevo')).toEqual(['#6B7690', '#A3ADC2']);
  });
});

describe('perfil', () => {
  const { iniciales, mesAnio } = require('../src/logica/formato');
  test('iniciales del nombre', () => {
    expect(iniciales('Oscar Cobos Jaime')).toBe('OC');
    expect(iniciales('  oscar ')).toBe('O');
    expect(iniciales('')).toBe('?');
  });
  test('mes y año en español', () => {
    expect(mesAnio('2026-12-16T10:00:00Z')).toMatch(/^dic\.? 2026$/);
  });
});
