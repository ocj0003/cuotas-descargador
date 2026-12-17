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

/** "Hoy · 21:00", "Mañana · 14:00" o "sáb 19 dic · 14:00" (hora de Madrid). */
export function cuando(iso: string, ahora: Date): string {
  const dia = diaMadrid(iso);
  const hoy = diaMadrid(ahora.toISOString());
  const manana = diaMadrid(new Date(ahora.getTime() + 24 * 3600 * 1000).toISOString());
  if (dia === hoy) return `Hoy · ${hora(iso)}`;
  if (dia === manana) return `Mañana · ${hora(iso)}`;
  return fechaPartido(iso);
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

/**
 * Dos colores de cada club (los de su equipación), para la línea bajo sus letras.
 * Los muy oscuros se aclaran un poco para que se vean sobre el fondo oscuro de la app.
 * No usamos escudos oficiales.
 */
const COLORES_EQUIPOS: Record<string, [string, string]> = {
  Barcelona: ['#A50044', '#2F6FD6'], 'Real Madrid': ['#FFFFFF', '#C9A227'], 'Atlético de Madrid': ['#CB3524', '#FFFFFF'],
  Betis: ['#00954C', '#FFFFFF'], Sevilla: ['#FFFFFF', '#D71920'], 'Real Sociedad': ['#1F7FD1', '#FFFFFF'],
  'Athletic Club': ['#EE2523', '#FFFFFF'], Villarreal: ['#FFE667', '#2F7BC0'], 'Alavés': ['#2F7FD1', '#FFFFFF'],
  'Racing de Santander': ['#FFFFFF', '#00A859'], Deportivo: ['#1F7FD1', '#FFFFFF'], Osasuna: ['#D2001F', '#3A6BC4'],
  Espanyol: ['#1F8FD8', '#FFFFFF'], 'Rayo Vallecano': ['#FFFFFF', '#E53027'], Valencia: ['#FFFFFF', '#F28C28'],
  'Celta de Vigo': ['#8AC3EE', '#FFFFFF'], Levante: ['#B4053F', '#2F6FC4'], Getafe: ['#2F7FC9', '#FFFFFF'],
  Elche: ['#FFFFFF', '#1E9E57'], 'Málaga': ['#3FB5E8', '#FFFFFF'], Girona: ['#CD2534', '#FFFFFF'],
  Mallorca: ['#E20613', '#FFD200'], 'Real Oviedo': ['#2F6FC4', '#FFFFFF'], 'Las Palmas': ['#FFE400', '#2F7BC0'],
};

export function coloresEquipo(nombre: string): [string, string] {
  return COLORES_EQUIPOS[nombre] ?? ['#6B7690', '#A3ADC2'];
}

/** Iniciales para el avatar: "Oscar Cobos Jaime" -> "OC". */
export function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '?';
  return (partes[0][0] + (partes[1]?.[0] ?? '')).toUpperCase();
}

/** "dic. 2026" (mes y año, en español). */
export function mesAnio(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', { timeZone: ZONA, month: 'short', year: 'numeric' }).format(new Date(iso));
}

/** "17 de enero de 2027" (hora de Madrid) */
export function fecha(iso: string): string {
  return new Intl.DateTimeFormat('es-ES', { timeZone: ZONA, day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso));
}

/** "Sáb 19" (pestaña de día, hora de Madrid). */
export function diaCorto(iso: string): string {
  const p = new Intl.DateTimeFormat('es-ES', { timeZone: ZONA, weekday: 'short', day: 'numeric' }).formatToParts(new Date(iso));
  const dia = (p.find((x) => x.type === 'weekday')?.value ?? '').replace('.', '');
  const num = p.find((x) => x.type === 'day')?.value ?? '';
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${num}`;
}

/** "Sábado 19" (cabecera de un día en la lista de partidos). */
export function diaLargo(iso: string): string {
  const p = new Intl.DateTimeFormat('es-ES', { timeZone: ZONA, weekday: 'long', day: 'numeric' }).formatToParts(new Date(iso));
  const dia = p.find((x) => x.type === 'weekday')?.value ?? '';
  const num = p.find((x) => x.type === 'day')?.value ?? '';
  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${num}`;
}
