/**
 * Cuentas: reglas puras (sin red), para poder probarlas.
 * Se entra con el email y un código que llega por correo (Supabase Auth, sin contraseñas).
 */

export interface Sesion {
  accessToken: string;
  refreshToken: string;
  caduca: number;  // milisegundos (Date.now()) en que caduca el accessToken
  usuario: { id: string; email: string };
}

export type ClavePlan = 'free' | 'mensual' | 'anual';

/** Fila de la tabla suscripciones (solo la puede escribir el servidor). */
export interface Suscripcion {
  plan: 'mensual' | 'anual';
  estado: 'activa' | 'cancelada' | 'impagada' | 'terminada';
  hasta: string | null;  // hasta cuándo está pagado (ISO)
  modo: 'prueba' | 'real';
}

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function emailValido(email: string): boolean {
  const e = normalizarEmail(email);
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
}

/** Deja solo los números del código (por si se pega con espacios). */
export function limpiarCodigo(texto: string): string {
  return texto.replace(/\D/g, '').slice(0, 10);
}

/** Supabase manda códigos de 6 a 10 números según cómo esté configurado. */
export function codigoCompleto(codigo: string): boolean {
  return /^\d{6,10}$/.test(codigo);
}

/** Convierte la respuesta de Supabase Auth en una sesión, o null si le falta algo. */
export function sesionDesdeRespuesta(json: unknown, ahora: number): Sesion | null {
  if (!json || typeof json !== 'object') return null;
  const r = json as Record<string, unknown>;
  const u = r.user as Record<string, unknown> | undefined;
  if (typeof r.access_token !== 'string' || typeof r.refresh_token !== 'string' || !u || typeof u.id !== 'string') return null;
  const caduca = typeof r.expires_at === 'number' ? r.expires_at * 1000
    : typeof r.expires_in === 'number' ? ahora + r.expires_in * 1000
      : ahora + 3600 * 1000;
  return {
    accessToken: r.access_token,
    refreshToken: r.refresh_token,
    caduca,
    usuario: { id: u.id, email: typeof u.email === 'string' ? u.email : '' },
  };
}

/** Renovamos la sesión si le quedan menos de 2 minutos. */
export function hayQueRenovar(s: Sesion, ahora: number): boolean {
  return s.caduca - ahora < 2 * 60 * 1000;
}

/** Qué plan tiene ahora. "cancelada" = no se renueva, pero vale hasta la fecha pagada. */
export function planActivo(s: Suscripcion | null, ahora: Date): ClavePlan {
  if (!s || (s.estado !== 'activa' && s.estado !== 'cancelada')) return 'free';
  if (s.hasta && new Date(s.hasta).getTime() <= ahora.getTime()) return 'free';
  if (!s.hasta && s.estado === 'cancelada') return 'free';
  return s.plan;
}

/** Mensaje claro para cada error de Supabase Auth. */
export function mensajeErrorCuenta(status: number, cuerpo: unknown): string {
  const c = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>;
  const codigo = String(c.error_code ?? c.code ?? '');
  const texto = String(c.msg ?? c.message ?? c.error_description ?? '').toLowerCase();

  if (status === 429 || codigo.includes('rate_limit') || texto.includes('rate limit'))
    return 'Has pedido demasiados códigos. Espera unos minutos y vuelve a probar.';
  if (codigo === 'otp_expired' || texto.includes('expired') || (texto.includes('invalid') && texto.includes('token')))
    return 'El código no es correcto o ha caducado. Revísalo o pide uno nuevo.';
  if (codigo === 'email_address_not_authorized' || texto.includes('not authorized'))
    return 'Todavía no podemos enviar emails a esa dirección. Falta configurar el envío de emails en el servidor.';
  if (codigo === 'email_address_invalid' || codigo === 'validation_failed' || texto.includes('invalid format'))
    return 'Ese email no es válido.';
  if (codigo === 'otp_disabled' || codigo === 'signup_disabled' || codigo === 'email_provider_disabled')
    return 'Ahora mismo no se pueden crear cuentas.';
  if (status >= 500) return 'El servidor no responde bien ahora mismo. Prueba en un rato.';
  return `No se ha podido completar (error ${status}). Prueba otra vez.`;
}

/** Texto de la etiqueta del plan. */
export function nombrePlan(p: ClavePlan): string {
  return p === 'mensual' ? 'PRO mensual' : p === 'anual' ? 'PRO anual' : 'Gratis';
}
