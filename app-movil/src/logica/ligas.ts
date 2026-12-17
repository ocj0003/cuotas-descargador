/** Competiciones que trae cuotas.json (LaLiga, Premier y Champions). */

/** Orden en el que se enseñan. Si llega otra, va detrás. */
export const ORDEN_LIGAS = ['LaLiga', 'Premier League', 'Champions League'];

/** La única competición con modelo propio y picks (está validado con partidos de LaLiga). */
export const LIGA_CON_MODELO = 'LaLiga';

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
  return liga === LIGA_CON_MODELO;
}
