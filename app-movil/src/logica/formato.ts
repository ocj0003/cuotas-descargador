/** Formatos en español de España y hora de Madrid. */
const ZONA = 'Europe/Madrid';

export function numero(x: number | null | undefined, decimales = 1): string {
  if (x === null || x === undefined || Number.isNaN(x)) return '–';
  return x.toLocaleString('es-ES', { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
}

export function cuota(x: number): string {
  return numero(x, 2);
}

export function porcentaje(x: number | null | undefined, decimales = 1): string {
  return x === null || x === undefined ? '–' : `${numero(x, decimales)} %`;
}

export function conSigno(x: number | null | undefined, decimales = 1, sufijo = ''): string {
  if (x === null || x === undefined) return '–';
  const s = x > 0 ? '+' : x < 0 ? '−' : '';
  return `${s}${numero(Math.abs(x), decimales)}${sufijo}`;
}

function partes(iso: string) {
  const f = new Date(iso);
  const p = new Intl.DateTimeFormat('es-ES', {
    timeZone: ZONA, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  }).formatToParts(f);
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? '';
  return { dia: v('weekday').replace('.', ''), num: v('day'), mes: v('month').replace('.', ''), hora: `${v('hour')}:${v('minute')}` };
}

/** "sáb 19 dic · 14:00" */
export function fechaPartido(iso: string): string {
  const p = partes(iso);
  return `${p.dia} ${p.num} ${p.mes} · ${p.hora}`;
}

/** "14:00" */
export function hora(iso: string): string {
  return partes(iso).hora;
}

/** "16/12/2026 16:39:56" (hora de Madrid) */
export function fechaHoraCompleta(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', {
    timeZone: ZONA, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).format(new Date(iso)).replace(',', '');
}

/** Clave del día en Madrid ("2026-12-19"), para agrupar partidos por día. */
export function diaMadrid(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

/** "Sábado 19 de diciembre" */
export function tituloDia(iso: string): string {
  const t = new Intl.DateTimeFormat('es-ES', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(iso));
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Abreviatura de 3 letras para el distintivo del equipo (no usamos escudos oficiales). */
const ABREVIATURAS: Record<string, string> = {
  'Atlético de Madrid': 'ATM', 'Athletic Club': 'ATH', 'Real Madrid': 'RMA', Barcelona: 'BAR', 'Real Sociedad': 'RSO',
  Betis: 'BET', 'Celta de Vigo': 'CEL', 'Rayo Vallecano': 'RAY', 'Racing de Santander': 'RAC', Deportivo: 'DEP',
  'Alavés': 'ALA', Elche: 'ELC', Getafe: 'GET', Girona: 'GIR', Levante: 'LEV', Mallorca: 'MLL', Osasuna: 'OSA',
  'Real Oviedo': 'OVI', Sevilla: 'SEV', Valencia: 'VAL', Villarreal: 'VIL', 'Málaga': 'MAL', 'Las Palmas': 'LPA',
  Espanyol: 'ESP',
};

export function abreviatura(nombre: string): string {
  return ABREVIATURAS[nombre] ?? nombre.normalize('NFD').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
}

/** Color estable para cada equipo (sin usar escudos oficiales) */
export function colorEquipo(nombre: string): string {
  const paleta = ['#2E7CF6', '#23D18B', '#F5B544', '#A78BFA', '#F25C5C', '#22B8CF', '#FB923C', '#E879F9', '#94A3B8', '#4ADE80'];
  let h = 0;
  for (const c of nombre) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return paleta[h % paleta.length];
}
