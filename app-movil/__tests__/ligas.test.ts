import { filtrarLiga, ligaDe, ligasDe, nombreCortoLiga, tieneModelo } from '../src/logica/ligas';

const p = (liga: string, local = 'A') => ({ liga, local });

describe('ligas', () => {
  test('salen en orden fijo, aunque lleguen mezcladas', () => {
    expect(ligasDe([p('Champions League'), p('Bundesliga'), p('LaLiga'), p('Serie A'), p('Premier League'), p('LaLiga')]))
      .toEqual(['LaLiga', 'Premier League', 'Serie A', 'Bundesliga', 'Champions League']);
  });

  test('Serie A y Ligue 1 tienen picks; la Bundesliga todavía no', () => {
    expect(tieneModelo('Serie A')).toBe(true);
    expect(tieneModelo('Ligue 1')).toBe(true);
    expect(tieneModelo('Bundesliga')).toBe(false);
    expect(nombreCortoLiga('Serie A')).toBe('Serie A');
  });

  test('una liga nueva va detrás y las vacías no salen', () => {
    expect(ligasDe([p('Serie A'), p('LaLiga'), p('')])).toEqual(['LaLiga', 'Serie A']);
    expect(ligasDe([])).toEqual([]);
  });

  test('filtrar: null deja todas', () => {
    const todos = [p('LaLiga', 'x'), p('Premier League', 'y')];
    expect(filtrarLiga(todos, null)).toHaveLength(2);
    expect(filtrarLiga(todos, 'Premier League').map((x) => x.local)).toEqual(['y']);
  });

  test('nombres cortos y modelo en LaLiga y Premier (no en Champions)', () => {
    expect(nombreCortoLiga('Champions League')).toBe('Champions');
    expect(nombreCortoLiga('LaLiga')).toBe('LaLiga');
    expect(tieneModelo('LaLiga')).toBe(true);
    expect(tieneModelo('Premier League')).toBe(true);
    expect(tieneModelo('Champions League')).toBe(false);
  });

  test('lo que no dice su liga es de LaLiga', () => {
    expect(ligaDe({})).toBe('LaLiga');
    expect(ligaDe({ liga: '' })).toBe('LaLiga');
    expect(ligaDe({ liga: 'Premier League' })).toBe('Premier League');
  });
});
