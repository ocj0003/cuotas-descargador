/** Planes de CuotasApp. Los precios son los previstos; todavía no se cobra nada. */
export interface Plan {
  clave: 'free' | 'mensual' | 'anual';
  nombre: string;
  precio: number;      // €
  periodo: 'mes' | 'año';
}

export const PLANES: Plan[] = [
  { clave: 'free', nombre: 'Free', precio: 0, periodo: 'mes' },
  { clave: 'mensual', nombre: 'Mensual', precio: 9.99, periodo: 'mes' },
  { clave: 'anual', nombre: 'Anual', precio: 89.99, periodo: 'año' },
];

/** Lo que costaría al mes el plan anual (89,99 / 12 = 7,50). */
export function precioMensual(p: Plan): number {
  return p.periodo === 'año' ? Math.round((p.precio / 12) * 100) / 100 : p.precio;
}

/** Cuánto se ahorra con el anual frente a pagar 12 meses del mensual, en % redondeado. */
export function ahorroAnual(mensual: Plan, anual: Plan): number {
  return Math.round((1 - anual.precio / (mensual.precio * 12)) * 100);
}

/** Qué incluirá PRO (lo que hoy ya es gratis para todos durante el lanzamiento). */
export const VENTAJAS_PRO = [
  'Todos los picks de la jornada',
  'Probabilidades y valor de cada apuesta',
  'Comparador de equipos y estadísticas',
  'Historial completo y verificable',
  'Alertas de cambios de cuota',
];
