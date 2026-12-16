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

export interface Datos {
  picks: Pick[];
  estadisticas: Estadisticas;
  porCategoria: EstadisticaCategoria[];
  partidos: Partido[];
  actualizado: string | null;   // cuándo se calcularon las cuotas
  demo: boolean;                // true = copia guardada (solo para probar)
}
