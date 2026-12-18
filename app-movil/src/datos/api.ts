/**
 * Lectura de datos. La app SOLO LEE:
 *  - picks, historial y estadísticas: Supabase (con la clave pública "publishable", que solo permite leer)
 *  - partidos y cuotas: cuotas.json del repositorio de GitHub
 *  - probabilidades Dixon-Coles y fichas de equipos: analisis.json del repositorio
 */
import type { Analisis, Datos, EstadisticaCategoria, Estadisticas, Partido, PartidoTenis, Pick } from './tipos';

const REPO = 'https://raw.githubusercontent.com/ocj0003/cuotas-descargador/master';
export const URL_CUOTAS = `${REPO}/cuotas.json`;
export const URL_ANALISIS = `${REPO}/analisis.json`;

export interface Config {
  supabaseUrl: string;
  clavePublica: string;
}

export const ESTADISTICAS_VACIAS: Estadisticas = {
  picks: 0, aciertos: 0, fallos: 0, nulos: 0, pendientes: 0, beneficio_unidades: 0,
  yield_pct: null, acierto_pct: null, cuota_media: null, probabilidad_media: null,
};

export class ErrorDatos extends Error {}

async function leerJson<T>(url: string, cabeceras: Record<string, string> = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, { headers: { Accept: 'application/json', ...cabeceras } });
  } catch {
    throw new ErrorDatos('Sin conexión. Comprueba tu internet.');
  }
  if (!r.ok) throw new ErrorDatos(`El servidor respondió ${r.status}.`);
  return (await r.json()) as T;
}

/** Consulta a una tabla o vista de Supabase (API REST). */
export function supabase<T>(config: Config, ruta: string): Promise<T> {
  const base = config.supabaseUrl.replace(/\/+$/, '');
  // Las claves nuevas (sb_publishable_...) no son JWT: van solo en "apikey".
  return leerJson<T>(`${base}/rest/v1/${ruta}`, { apikey: config.clavePublica });
}

/** Los números que llegan como texto (numeric de Postgres) se pasan a número. */
function aNumero(x: unknown): number | null {
  if (x === null || x === undefined || x === '') return null;
  const n = typeof x === 'number' ? x : Number(x);
  return Number.isFinite(n) ? n : null;
}

export function normalizarPick(f: Record<string, unknown>): Pick {
  return {
    ...(f as unknown as Pick),
    cuota: aNumero(f.cuota) ?? 0,
    probabilidad: aNumero(f.probabilidad) ?? 0,
    valor: aNumero(f.valor) ?? 0,
    goles_local: aNumero(f.goles_local),
    goles_visitante: aNumero(f.goles_visitante),
    beneficio: aNumero(f.beneficio),
  };
}

export function normalizarEstadisticas(f: Record<string, unknown> | undefined): Estadisticas {
  if (!f) return ESTADISTICAS_VACIAS;
  const n = (k: keyof Estadisticas) => aNumero(f[k]);
  return {
    picks: n('picks') ?? 0, aciertos: n('aciertos') ?? 0, fallos: n('fallos') ?? 0, nulos: n('nulos') ?? 0,
    pendientes: n('pendientes') ?? 0, beneficio_unidades: n('beneficio_unidades') ?? 0,
    yield_pct: n('yield_pct'), acierto_pct: n('acierto_pct'), cuota_media: n('cuota_media'),
    probabilidad_media: n('probabilidad_media'),
  };
}

export async function cargarDatos(config: Config): Promise<Datos> {
  const [picks, est, cat, cuotas, analisis] = await Promise.all([
    supabase<Record<string, unknown>[]>(config, 'historial?select=*&order=fecha_partido.desc'),
    supabase<Record<string, unknown>[]>(config, 'estadisticas?select=*'),
    supabase<Record<string, unknown>[]>(config, 'estadisticas_por_categoria?select=*&order=picks.desc'),
    leerJson<{ actualizado?: string; partidos?: Partido[]; tenis?: PartidoTenis[] }>(`${URL_CUOTAS}?t=${Date.now()}`),
    // El análisis es un extra: si no se puede leer, la app sigue funcionando sin él
    leerJson<Analisis>(`${URL_ANALISIS}?t=${Date.now()}`).then(validarAnalisis).catch(() => null),
  ]);
  return {
    picks: picks.map(normalizarPick),
    estadisticas: normalizarEstadisticas(est[0]),
    porCategoria: cat.map((c) => ({
      categoria: String(c.categoria), picks: aNumero(c.picks) ?? 0, aciertos: aNumero(c.aciertos) ?? 0,
      fallos: aNumero(c.fallos) ?? 0, beneficio_unidades: aNumero(c.beneficio_unidades) ?? 0, yield_pct: aNumero(c.yield_pct),
    }) as EstadisticaCategoria),
    partidos: cuotas.partidos ?? [],
    tenis: Array.isArray(cuotas.tenis) ? cuotas.tenis : [],
    analisis,
    actualizado: cuotas.actualizado ?? null,
    demo: false,
  };
}

/** Solo se acepta un analisis.json con la forma esperada. */
export function validarAnalisis(a: unknown): Analisis | null {
  const x = a as Analisis | null;
  return x && Array.isArray(x.partidos) && Array.isArray(x.equipos) && x.modelo ? x : null;
}
