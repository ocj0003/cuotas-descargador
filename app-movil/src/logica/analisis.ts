/** Reglas para usar analisis.json: buscar la predicción de un partido y comparar dos equipos. */
import type { Analisis, FichaEquipo, Partido, PrediccionPartido } from '../datos/tipos';
import { numero } from './formato';

const SEIS_HORAS = 6 * 60 * 60 * 1000;

/** La predicción Dixon-Coles de un partido de cuotas.json (mismos equipos y misma fecha). */
export function prediccionDePartido(a: Analisis | null | undefined, p: Partido): PrediccionPartido | undefined {
  return a?.partidos.find((x) => x.disponible && x.local === p.local && x.visitante === p.visitante &&
    Math.abs(new Date(x.fecha).getTime() - new Date(p.fecha).getTime()) < SEIS_HORAS);
}

export function fichaEquipo(a: Analisis | null | undefined, nombre: string | undefined): FichaEquipo | undefined {
  return nombre ? a?.equipos.find((e) => e.nombre === nombre) : undefined;
}

/** Índice 100 = media de la liga. Ataque: más es mejor. Defensa: se da la vuelta para que más también sea mejor. */
export function indiceAtaque(f: FichaEquipo): number | null {
  return f.ataque ? Math.round(f.ataque * 100) : null;
}

export function indiceDefensa(f: FichaEquipo): number | null {
  return f.defensa ? Math.round(100 / f.defensa) : null;
}

export interface FilaComparacion {
  etiqueta: string;
  a: string;
  b: string;
  mejor: 'a' | 'b' | null;   // null = iguales o sin dato
  cuotaA: number | null;     // parte de la barra (0-1) que se lleva A; null = sin barra
}

function puntosPorPartido(pts: number, pj: number): number | null {
  return pj ? pts / pj : null;
}

/** Filas de la comparación de dos equipos. `masEsMejor = false` para posición, goles en contra… */
export function filasComparacion(a: FichaEquipo, b: FichaEquipo): FilaComparacion[] {
  const filas: [string, number | null, number | null, boolean, (x: number) => string, boolean][] = [
    // etiqueta, valor A, valor B, más es mejor, formato, con barra
    ['Posición', a.posicion, b.posicion, false, (x) => `${x}º`, false],
    ['Puntos', a.pts, b.pts, true, (x) => String(x), true],
    ['Goles a favor por partido', a.gf_media, b.gf_media, true, (x) => numero(x, 2), true],
    ['Goles en contra por partido', a.gc_media, b.gc_media, false, (x) => numero(x, 2), true],
    ['Puntos por partido en casa', puntosPorPartido(a.casa.pts, a.casa.pj), puntosPorPartido(b.casa.pts, b.casa.pj), true, (x) => numero(x, 2), true],
    ['Puntos por partido fuera', puntosPorPartido(a.fuera.pts, a.fuera.pj), puntosPorPartido(b.fuera.pts, b.fuera.pj), true, (x) => numero(x, 2), true],
    ['Partidos con más de 2,5 goles', a.mas_2_5_pct, b.mas_2_5_pct, true, (x) => `${numero(x, 0)} %`, true],
    ['Partidos en que marcan los dos', a.ambos_marcan_pct, b.ambos_marcan_pct, true, (x) => `${numero(x, 0)} %`, true],
    ['Porterías a cero', a.porteria_cero_pct, b.porteria_cero_pct, true, (x) => `${numero(x, 0)} %`, true],
    ['Ataque (modelo, 100 = media)', indiceAtaque(a), indiceAtaque(b), true, (x) => String(x), true],
    ['Defensa (modelo, 100 = media)', indiceDefensa(a), indiceDefensa(b), true, (x) => String(x), true],
  ];
  return filas.map(([etiqueta, va, vb, masEsMejor, f, barra]) => {
    const hay = va !== null && vb !== null;
    // "más de 2,5" y "marcan los dos" no son ni buenos ni malos: no se marca ganador
    const neutra = etiqueta.startsWith('Partidos');
    const mejor = !hay || neutra || va === vb ? null : (va > vb) === masEsMejor ? 'a' : 'b';
    const total = hay ? va + vb : 0;
    return {
      etiqueta,
      a: va === null ? '–' : f(va),
      b: vb === null ? '–' : f(vb),
      mejor,
      cuotaA: barra && hay && total > 0 ? va / total : null,
    };
  });
}
