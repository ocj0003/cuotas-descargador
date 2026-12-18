/** Datos tal como llegan de Supabase (vista "historial") y de cuotas.json. */

export type Estado = 'pendiente' | 'acierto' | 'fallo' | 'nulo';

export interface PartidoDetalle {
  fecha: string;
  rival: string;
  marcador: string;
  resultado: 'V' | 'E' | 'D' | string;
  dato: number;
}

export interface Detalle {
  explicacion: string;
  prob_casa: number;
  estadistica: string;
  esperado_local: number;
  esperado_visitante: number;
  cuotas: { casa: string; cuota: number }[];
  forma_local: string;
  forma_visitante: string;
  titulo_local: string;
  titulo_visitante: string;
  etiqueta_local: string;
  etiqueta_visitante: string;
  ultimos_local: PartidoDetalle[];
  ultimos_visitante: PartidoDetalle[];
}

export interface Pick {
  id: number;
  creado_en: string;      // cuándo se guardó (lo pone la base de datos)
  id_partido: string;
  fecha_partido: string;
  liga: string;
  local: string;
  visitante: string;
  texto: string;
  categoria: string;
  cuota: number;
  casa: string;
  probabilidad: number;   // %
  valor: number;          // %
  modelo: string;
  detalle: Detalle | null;
  hash: string;
  estado: Estado;
  goles_local: number | null;
  goles_visitante: number | null;
  beneficio: number | null;
  comprobado_en: string | null;
}

export interface Estadisticas {
  picks: number;
  aciertos: number;
  fallos: number;
  nulos: number;
  pendientes: number;
  beneficio_unidades: number;
  yield_pct: number | null;
  acierto_pct: number | null;
  cuota_media: number | null;
  probabilidad_media: number | null;
}

export interface EstadisticaCategoria {
  categoria: string;
  picks: number;
  aciertos: number;
  fallos: number;
  beneficio_unidades: number;
  yield_pct: number | null;
}

export interface MejorCuota {
  cuota: number;
  casa: string;
}

export interface Partido {
  liga: string;
  fecha: string;
  local: string;
  visitante: string;
  mejor_local: MejorCuota;
  mejor_empate: MejorCuota;
  mejor_visitante: MejorCuota;
  numero_casas: number;
}

/** analisis.json: probabilidades del modelo Dixon-Coles y fichas de los equipos. */
export interface PrediccionPartido {
  fecha: string;
  local: string;
  visitante: string;
  disponible: boolean;
  pocos_datos?: boolean;
  prob_local?: number;      // %
  prob_empate?: number;
  prob_visitante?: number;
  goles_local?: number;     // goles esperados
  goles_visitante?: number;
  mas_2_5?: number;         // %
  ambos_marcan?: number;    // %
  marcadores?: { marcador: string; prob: number }[];
}

export interface Resumen {
  pj: number;
  g: number;
  e: number;
  p: number;
  gf: number;
  gc: number;
  pts: number;
  gf_media: number | null;
  gc_media: number | null;
}

export interface PartidoForma {
  fecha: string;            // AAAA-MM-DD
  rival: string;
  en_casa: boolean;
  marcador: string;         // goles local - goles visitante
  resultado: 'V' | 'E' | 'D';
}

export interface FichaEquipo extends Resumen {
  nombre: string;
  liga?: string;            // 'LaLiga' o 'Premier League' (los análisis antiguos no la tienen: LaLiga)
  posicion: number;
  dg: number;
  casa: Resumen;
  fuera: Resumen;
  mas_2_5_pct: number | null;
  ambos_marcan_pct: number | null;
  porteria_cero_pct: number | null;
  sin_marcar_pct: number | null;
  forma: PartidoForma[];    // del más reciente al más antiguo
  ataque: number | null;    // Dixon-Coles: 1 = media, más = marca más
  defensa: number | null;   // Dixon-Coles: 1 = media, más = encaja más
}

/** Mejores cuotas 1X2 de un partido. */
export interface Cuotas1X2 {
  '1': number;
  X: number;
  '2': number;
}

export type Resultado1X2 = keyof Cuotas1X2;

export interface MovimientoPartido {
  fecha: string;
  local: string;
  visitante: string;
  primera: Cuotas1X2;          // la primera vez que vimos el partido
  primera_t: string;
  actual: Cuotas1X2;
  actual_desde: string;        // desde cuándo están así
  anterior: Cuotas1X2 | null;  // las de justo antes del último cambio
  cambio_pct: Cuotas1X2;       // % de cambio de la cuota desde la primera
  cambios: number;
}

export interface Movimientos {
  actualizado: string | null;
  destacado_pct: number;
  partidos: MovimientoPartido[];
  picks: Record<string, { cuota: number; casa: string }>;  // clave: id_partido|texto
}

export interface Analisis {
  generado: string;
  modelo: { nombre: string; version: string; partidos_usados: number; listo: boolean };
  datos_hasta: string;
  temporada: string;
  partidos: PrediccionPartido[];
  equipos: FichaEquipo[];
  movimientos?: Movimientos | null;
  /** Una entrada por liga con modelo (los análisis antiguos no la tienen). */
  ligas?: { liga: string; partidos_usados: number; listo: boolean; datos_hasta: string; temporada: string }[];
}

/** Tenis (cuotas.json "tenis"): ganador del partido, sin empate. */
export interface PartidoTenis {
  id: string;
  circuito: string;       // 'ATP' o 'WTA'
  torneo: string;         // 'Brisbane'
  fecha: string;
  jugador_1: string;
  jugador_2: string;
  mejor_1: MejorCuota;
  mejor_2: MejorCuota;
  numero_casas: number;
}

export interface Datos {
  picks: Pick[];
  estadisticas: Estadisticas;
  porCategoria: EstadisticaCategoria[];
  partidos: Partido[];
  tenis?: PartidoTenis[];       // los datos antiguos (y la demo) no lo tienen
  analisis?: Analisis | null;   // si falta (o es una copia antigua), la app funciona sin él
  actualizado: string | null;   // cuándo se calcularon las cuotas
  demo: boolean;                // true = copia guardada (solo para probar)
}
