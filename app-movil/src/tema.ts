/** Identidad visual de CuotaClara: oscuro premium, azul eléctrico para navegar y verde para lo positivo. */
export const colores = {
  fondo: '#070B16',
  superficie: '#0F1626',
  superficie2: '#151E33',
  borde: '#1F2A44',
  texto: '#F5F7FB',
  texto2: '#A3ADC2',
  texto3: '#6B7690',
  azul: '#2E7CF6',
  azulSuave: 'rgba(46,124,246,0.16)',
  verde: '#23D18B',
  verdeSuave: 'rgba(35,209,139,0.14)',
  rojo: '#F25C5C',
  rojoSuave: 'rgba(242,92,92,0.14)',
  ambar: '#F5B544',
  ambarSuave: 'rgba(245,181,68,0.14)',
} as const;

export const fuentes = {
  normal: 'Inter_400Regular',
  media: 'Inter_600SemiBold',
  negrita: 'Inter_800ExtraBold',
} as const;

export const espacio = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32 } as const;
export const radio = { s: 8, m: 14, l: 20, pill: 999 } as const;

/** Color de cada mercado (etiqueta de la tarjeta) */
export const coloresCategoria: Record<string, { fondo: string; texto: string }> = {
  goles: { fondo: colores.verdeSuave, texto: colores.verde },
  'córners': { fondo: colores.azulSuave, texto: '#7FB0FF' },
  'tarjetas amarillas': { fondo: colores.ambarSuave, texto: colores.ambar },
  paradas: { fondo: 'rgba(167,139,250,0.16)', texto: '#C4B5FD' },
  'ambos marcan': { fondo: 'rgba(251,146,60,0.16)', texto: '#FDBA74' },
  resultado: { fondo: 'rgba(163,173,194,0.14)', texto: colores.texto2 },
};
