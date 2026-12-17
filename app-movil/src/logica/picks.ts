/** Reglas de la app: qué picks son de la jornada, cuál es el destacado, filtros y probabilidades de mercado. */
import type { Estado, Partido, Pick } from '../datos/tipos';
import { diaCorto, diaLargo, diaMadrid } from './formato';

const TRES_HORAS = 3 * 60 * 60 * 1000;

/** Picks que todavía no se han jugado (o empezaron hace menos de 3 horas), del más cercano al más lejano. */
export function picksDeLaJornada(picks: Pick[], ahora: Date): Pick[] {
  return picks
    .filter((p) => p.estado === 'pendiente' && new Date(p.fecha_partido).getTime() > ahora.getTime() - TRES_HORAS)
    .sort((a, b) => a.fecha_partido.localeCompare(b.fecha_partido));
}

/** El pick destacado es el de más probabilidad de la jornada. */
export function pickDestacado(jornada: Pick[]): Pick | null {
  return jornada.reduce<Pick | null>((mejor, p) => (!mejor || p.probabilidad > mejor.probabilidad ? p : mejor), null);
}

export type Filtro = 'todos' | 'ganados' | 'perdidos' | 'pendientes';

export function filtrarHistorial(picks: Pick[], filtro: Filtro): Pick[] {
  const por: Record<Filtro, (e: Estado) => boolean> = {
    todos: () => true,
    ganados: (e) => e === 'acierto',
    perdidos: (e) => e === 'fallo',
    pendientes: (e) => e === 'pendiente',
  };
  return picks.filter((p) => por[filtro](p.estado)).sort((a, b) => b.fecha_partido.localeCompare(a.fecha_partido));
}

/** Probabilidades que dan las cuotas, quitando el margen de las casas. */
export function probabilidadesMercado(p: Partido): { local: number; empate: number; visitante: number; margen: number } | null {
  const c = [p.mejor_local.cuota, p.mejor_empate.cuota, p.mejor_visitante.cuota];
  if (c.some((x) => !x || x <= 1)) return null;
  const inv = c.map((x) => 1 / x);
  const suma = inv.reduce((a, b) => a + b, 0);
  return { local: (inv[0] / suma) * 100, empate: (inv[1] / suma) * 100, visitante: (inv[2] / suma) * 100, margen: (suma - 1) * 100 };
}

/** Identificador de un partido de cuotas.json (no trae id): fecha + equipos. */
export function idPartido(p: { fecha: string; local: string; visitante: string }): string {
  return `${p.fecha}|${p.local}|${p.visitante}`;
}

/** El pick que corresponde a un partido (mismos equipos y misma fecha). */
export function pickDePartido(p: Partido, picks: Pick[]): Pick | undefined {
  return picks.find((k) => k.local === p.local && k.visitante === p.visitante &&
    Math.abs(new Date(k.fecha_partido).getTime() - new Date(p.fecha).getTime()) < 6 * 60 * 60 * 1000);
}

/** Partidos que aún no han empezado, ordenados por fecha. */
export function proximosPartidos(partidos: Partido[], ahora: Date): Partido[] {
  return partidos.filter((p) => new Date(p.fecha).getTime() > ahora.getTime()).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export interface DiaPartidos {
  clave: string;      // "2026-12-19" (día en Madrid)
  corto: string;      // "Sáb 19"
  largo: string;      // "Sábado 19"
  partidos: Partido[];
}

/** Los partidos agrupados por día (hora de Madrid), en orden. */
export function partidosPorDia(partidos: Partido[]): DiaPartidos[] {
  const dias: DiaPartidos[] = [];
  for (const p of [...partidos].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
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
