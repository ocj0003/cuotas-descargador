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

/**
 * Pagos con Stripe (enlaces de pago, sin servidor propio).
 * Los enlaces vienen de la configuración (GitHub secrets). Mientras no se puedan cobrar pagos
 * reales, SOLO se aceptan enlaces de prueba (buy.stripe.com/test_...).
 */
export interface EnlacesPago {
  mensual: string;
  anual: string;
  portal: string;
}

export function enlacePagoValido(url: string, permitirReales: boolean): boolean {
  const m = /^https:\/\/buy\.stripe\.com\/(test_)?[A-Za-z0-9]{6,64}$/.exec(url.trim());
  return !!m && (permitirReales || m[1] === 'test_');
}

export function enlacePortalValido(url: string, permitirReales: boolean): boolean {
  const m = /^https:\/\/billing\.stripe\.com\/p\/login\/(test_)?[A-Za-z0-9]{6,64}$/.exec(url.trim());
  return !!m && (permitirReales || m[1] === 'test_');
}

export function esPrueba(url: string): boolean {
  return /\/test_[A-Za-z0-9]+$/.test(url.trim());
}

/** El enlace de pago con el usuario (para saber quién ha pagado) y su email ya puesto. */
export function urlPago(base: string, usuarioId: string, email: string): string {
  const p = new URLSearchParams({ client_reference_id: usuarioId });
  if (email) p.set('prefilled_email', email);
  return `${base.trim()}?${p.toString()}`;
}

export function urlPortal(base: string, email: string): string {
  return email ? `${base.trim()}?${new URLSearchParams({ prefilled_email: email }).toString()}` : base.trim();
}
