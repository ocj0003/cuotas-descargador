/** Tenis (fase T1): solo cuotas del ganador del partido de los torneos ATP y WTA más grandes. */
import type { PartidoTenis } from '../datos/tipos';
import { diaCorto, diaLargo, diaMadrid } from './formato';

/** Un partido que empezó hace menos de esto todavía se enseña (las cuotas pueden seguir ahí). */
const MARGEN_INICIO = 30 * 60 * 1000;

/** Partidos que no han empezado (o acaban de empezar), del más cercano al más lejano. */
export function proximosTenis(lista: PartidoTenis[] | undefined, ahora: Date): PartidoTenis[] {
  return (lista ?? [])
    .filter((p) => new Date(p.fecha).getTime() > ahora.getTime() - MARGEN_INICIO)
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));
}

export interface DiaTenis {
  clave: string;
  corto: string;
  largo: string;
  partidos: PartidoTenis[];
}

/** Agrupados por día (hora de Madrid). */
export function tenisPorDia(lista: PartidoTenis[]): DiaTenis[] {
  const dias: DiaTenis[] = [];
  for (const p of lista) {
    const clave = diaMadrid(p.fecha);
    let d = dias.find((x) => x.clave === clave);
    if (!d) {
      d = { clave, corto: diaCorto(p.fecha), largo: diaLargo(p.fecha), partidos: [] };
      dias.push(d);
    }
    d.partidos.push(p);
  }
  return dias;
}

/** Probabilidad de cada jugador según las mejores cuotas, quitando el margen de las casas. */
export function probabilidadesTenis(p: PartidoTenis): { j1: number; j2: number; margen: number } | null {
  const [c1, c2] = [p.mejor_1.cuota, p.mejor_2.cuota];
  if (!(c1 > 1) || !(c2 > 1)) return null;
  const suma = 1 / c1 + 1 / c2;
  return { j1: (100 / c1) / suma, j2: (100 / c2) / suma, margen: (suma - 1) * 100 };
}
