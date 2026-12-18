import type { PartidoTenis } from '../src/datos/tipos';
import { probabilidadesTenis, proximosTenis, tenisPorDia } from '../src/logica/tenis';

const p = (id: string, fecha: string, c1 = 1.8, c2 = 2.1): PartidoTenis => ({
  id, circuito: 'ATP', torneo: 'Brisbane', fecha, jugador_1: 'A', jugador_2: 'B',
  mejor_1: { cuota: c1, casa: 'bet365' }, mejor_2: { cuota: c2, casa: 'Winamax' }, numero_casas: 3,
});

describe('tenis', () => {
  const ahora = new Date('2026-12-29T10:00:00Z');

  test('próximos: fuera los ya empezados hace rato, en orden', () => {
    const lista = [p('c', '2026-12-30T02:00:00Z'), p('a', '2026-12-29T08:00:00Z'), p('b', '2026-12-29T09:45:00Z')];
    expect(proximosTenis(lista, ahora).map((x) => x.id)).toEqual(['b', 'c']);
    expect(proximosTenis(undefined, ahora)).toEqual([]);
  });

  test('por día en hora de Madrid', () => {
    // 23:30 UTC del 29 ya es día 30 en Madrid
    const dias = tenisPorDia([p('a', '2026-12-29T12:00:00Z'), p('b', '2026-12-29T23:30:00Z'), p('c', '2026-12-30T10:00:00Z')]);
    expect(dias.map((d) => [d.clave, d.partidos.map((x) => x.id)])).toEqual([
      ['2026-12-29', ['a']], ['2026-12-30', ['b', 'c']],
    ]);
  });

  test('probabilidad sin el margen de las casas', () => {
    const r = probabilidadesTenis(p('a', '2026-12-29T12:00:00Z', 1.8, 2.1))!;
    expect(r.j1 + r.j2).toBeCloseTo(100, 6);
    expect(r.j1).toBeCloseTo(53.85, 1);
    expect(r.margen).toBeCloseTo(3.17, 1);
    expect(probabilidadesTenis(p('x', '2026-12-29T12:00:00Z', 0, 2))).toBeNull();
  });
});
