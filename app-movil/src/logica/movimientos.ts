/** Cambios de cuota: buscar los de un partido, elegir los más importantes y la cuota actual de un pick. */
import type { Analisis, MovimientoPartido, Partido, Pick, Resultado1X2 } from '../datos/tipos';

const SEIS_HORAS = 6 * 60 * 60 * 1000;
export const RESULTADOS: Resultado1X2[] = ['1', 'X', '2'];

/** Un cambio pequeño en probabilidad no se destaca aunque la cuota cambie mucho (pasa con cuotas muy altas). */
const MIN_PUNTOS_PROBABILIDAD = 1.5;

export function movimientoDePartido(a: Analisis | null | undefined, p: { fecha: string; local: string; visitante: string }): MovimientoPartido | undefined {
  return a?.movimientos?.partidos.find((m) => m.local === p.local && m.visitante === p.visitante &&
    Math.abs(new Date(m.fecha).getTime() - new Date(p.fecha).getTime()) < SEIS_HORAS);
}

/** Puntos de probabilidad que gana (+) o pierde (−) un resultado: 1/cuota nueva − 1/cuota vieja. */
export function puntosProbabilidad(vieja: number, nueva: number): number {
  return (1 / nueva - 1 / vieja) * 100;
}

export function nombreResultado(m: { local: string; visitante: string }, r: Resultado1X2): string {
  return r === '1' ? `Gana ${m.local}` : r === '2' ? `Gana ${m.visitante}` : 'Empate';
}

export interface Cambio {
  movimiento: MovimientoPartido;
  resultado: Resultado1X2;
  de: number;
  a: number;
  pct: number;      // % que cambia la cuota
  puntos: number;   // puntos de probabilidad
}

/** Los cambios de cuota más grandes de los partidos que aún no han empezado, del más importante al menos. */
export function cambiosDestacados(a: Analisis | null | undefined, partidos: Partido[], ahora: Date): Cambio[] {
  const umbral = a?.movimientos?.destacado_pct ?? 5;
  const cambios: Cambio[] = [];
  for (const p of partidos) {
    if (new Date(p.fecha).getTime() <= ahora.getTime()) continue;
    const m = movimientoDePartido(a, p);
    if (!m) continue;
    for (const r of RESULTADOS) {
      const de = m.primera[r];
      const hasta = m.actual[r];
      const pct = m.cambio_pct[r];
      const puntos = puntosProbabilidad(de, hasta);
      if (Math.abs(pct) >= umbral && Math.abs(puntos) >= MIN_PUNTOS_PROBABILIDAD) {
        cambios.push({ movimiento: m, resultado: r, de, a: hasta, pct, puntos });
      }
    }
  }
  return cambios.sort((x, y) => Math.abs(y.puntos) - Math.abs(x.puntos));
}

/** Cuota de un pick pendiente en la última actualización, comparada con la que tenía al publicarse. */
export function cuotaActualPick(a: Analisis | null | undefined, pick: Pick): { cuota: number; casa: string; pct: number } | undefined {
  if (pick.estado !== 'pendiente') return undefined;
  const x = a?.movimientos?.picks[`${pick.id_partido}|${pick.texto}`];
  if (!x || !pick.cuota) return undefined;
  return { ...x, pct: Math.round((x.cuota / pick.cuota - 1) * 1000) / 10 };
}
