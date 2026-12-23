/** Competiciones que trae cuotas.json (LaLiga, Premier, Champions, Serie A y Bundesliga). */

/** Orden en el que se enseñan. Si llega otra, va detrás. */
export const ORDEN_LIGAS = ['LaLiga', 'Premier League', 'Serie A', 'Bundesliga', 'Champions League'];

/** Ligas con modelo propio y picks (las dos se han probado con tres temporadas). */
export const LIGAS_CON_MODELO = ['LaLiga', 'Premier League', 'Serie A', 'Ligue 1'];

const CORTOS: Record<string, string> = { 'Premier League': 'Premier', 'Champions League': 'Champions' };

/** 'Champions League' -> 'Champions' (para los botones). */
export function nombreCortoLiga(liga: string): string {
  return CORTOS[liga] ?? liga;
}

/** Ligas que tienen algún partido, en el orden de ORDEN_LIGAS. */
export function ligasDe(partidos: { liga: string }[]): string[] {
  const hay = new Set(partidos.map((p) => p.liga).filter(Boolean));
  const conocidas = ORDEN_LIGAS.filter((l) => hay.has(l));
  const otras = [...hay].filter((l) => !ORDEN_LIGAS.includes(l)).sort();
  return [...conocidas, ...otras];
}

/** Partidos de una liga (null = todas). */
export function filtrarLiga<T extends { liga: string }>(partidos: T[], liga: string | null): T[] {
  return liga ? partidos.filter((p) => p.liga === liga) : partidos;
}

export function tieneModelo(liga: string): boolean {
  return LIGAS_CON_MODELO.includes(liga);
}

/** Liga de un pick o un equipo. Los datos antiguos no la dicen: son de LaLiga. */
export function ligaDe(x: { liga?: string | null }): string {
  return x.liga || 'LaLiga';
}
