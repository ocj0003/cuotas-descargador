/** Alertas: qué avisar según las preferencias (picks de la jornada, cambios de cuota y partidos de tus equipos). */
import type { Datos } from '../datos/tipos';
import { cuota, numero } from './formato';
import { cambiosDestacados, nombreResultado } from './movimientos';
import { idPartido, picksDeLaJornada, proximosPartidos } from './picks';

export interface PrefsAlertas {
  cambios: boolean;      // avisar de cambios de cuota
  umbral: number;        // a partir de qué % de cambio
  picks: boolean;        // avisar de los picks de la jornada
  favoritos: string[];   // equipos favoritos
}

export const PREFS_INICIALES: PrefsAlertas = { cambios: true, umbral: 10, picks: true, favoritos: [] };
export const UMBRALES = [5, 10, 15];

export type TipoAlerta = 'pick' | 'cambio' | 'favorito';

export interface Alerta {
  clave: string;
  tipo: TipoAlerta;
  local: string;
  visitante: string;
  detalle: string;
  fecha: string;   // del partido
  ruta: string;
}

const ORDEN: Record<TipoAlerta, number> = { pick: 0, cambio: 1, favorito: 2 };

/** Normaliza lo guardado en el móvil (puede ser de una versión anterior o estar roto). */
export function leerPrefs(guardado: unknown): PrefsAlertas {
  const g = (guardado && typeof guardado === 'object' ? guardado : {}) as Partial<PrefsAlertas>;
  return {
    cambios: typeof g.cambios === 'boolean' ? g.cambios : PREFS_INICIALES.cambios,
    umbral: UMBRALES.includes(Number(g.umbral)) ? Number(g.umbral) : PREFS_INICIALES.umbral,
    picks: typeof g.picks === 'boolean' ? g.picks : PREFS_INICIALES.picks,
    favoritos: Array.isArray(g.favoritos) ? g.favoritos.filter((x): x is string => typeof x === 'string') : [],
  };
}

export function calcularAlertas(datos: Datos, prefs: PrefsAlertas, ahora: Date): Alerta[] {
  const lista: Alerta[] = [];

  if (prefs.picks) {
    for (const p of picksDeLaJornada(datos.picks, ahora)) {
      if (new Date(p.fecha_partido).getTime() <= ahora.getTime()) continue;
      lista.push({ clave: `pick${p.id}`, tipo: 'pick', local: p.local, visitante: p.visitante, fecha: p.fecha_partido,
        detalle: `Pick: ${p.texto} · ${cuota(p.cuota)}`, ruta: `/pick/${p.id}` });
    }
  }

  if (prefs.cambios) {
    for (const c of cambiosDestacados(datos.analisis, datos.partidos, ahora)) {
      if (Math.abs(c.pct) < prefs.umbral) continue;
      const m = c.movimiento;
      lista.push({ clave: `cambio${m.fecha}${m.local}${c.resultado}`, tipo: 'cambio', local: m.local, visitante: m.visitante,
        fecha: m.fecha, ruta: `/partido/${encodeURIComponent(idPartido(m))}`,
        detalle: `${nombreResultado(m, c.resultado)}: ${cuota(c.de)} → ${cuota(c.a)} (${c.pct < 0 ? '↓' : '↑'} ${numero(Math.abs(c.pct))} %)` });
    }
  }

  if (prefs.favoritos.length) {
    for (const p of proximosPartidos(datos.partidos, ahora)) {
      const fav = [p.local, p.visitante].filter((n) => prefs.favoritos.includes(n));
      // si el partido ya tiene otra alerta (pick o cambio de cuota), no se repite
      if (!fav.length || lista.some((a) => a.local === p.local && a.visitante === p.visitante && a.fecha.slice(0, 10) === p.fecha.slice(0, 10))) continue;
      lista.push({ clave: `fav${p.fecha}${p.local}`, tipo: 'favorito', local: p.local, visitante: p.visitante, fecha: p.fecha,
        ruta: `/partido/${encodeURIComponent(idPartido(p))}`,
        detalle: `Juega ${fav.join(' y ')} · ${cuota(p.mejor_local.cuota)} / ${cuota(p.mejor_empate.cuota)} / ${cuota(p.mejor_visitante.cuota)}` });
    }
  }

  return lista.sort((a, b) => a.fecha.localeCompare(b.fecha) || ORDEN[a.tipo] - ORDEN[b.tipo]);
}
