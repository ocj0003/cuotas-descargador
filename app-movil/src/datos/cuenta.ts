/**
 * Cuenta con email y código (Supabase Auth, API REST, sin librerías extra).
 * La sesión se guarda solo en este móvil. El plan PRO se lee de la tabla "suscripciones",
 * que cada usuario solo puede LEER (y solo su fila); la escribe el servidor al confirmar un pago.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { hayQueRenovar, mensajeErrorCuenta, normalizarEmail, sesionDesdeRespuesta, type Sesion, type Suscripcion } from '../logica/cuenta';
import type { Config } from './api';

export const CLAVE_SESION = 'cuotasapp:sesion:v1';

export class ErrorCuenta extends Error {
  constructor(mensaje: string, readonly status = 0) {
    super(mensaje);
  }
}

function base(config: Config): string {
  return config.supabaseUrl.replace(/\/+$/, '');
}

async function llamarAuth(config: Config, ruta: string, cuerpo: unknown, token?: string): Promise<unknown> {
  let r: Response;
  try {
    r = await fetch(`${base(config)}/auth/v1/${ruta}`, {
      method: 'POST',
      headers: {
        apikey: config.clavePublica,
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(cuerpo),
    });
  } catch {
    throw new ErrorCuenta('Sin conexión. Comprueba tu internet.');
  }
  const texto = await r.text();
  let json: unknown = null;
  try {
    json = texto ? JSON.parse(texto) : null;
  } catch {
    json = null;
  }
  if (!r.ok) throw new ErrorCuenta(mensajeErrorCuenta(r.status, json), r.status);
  return json;
}

async function guardar(s: Sesion | null): Promise<void> {
  try {
    if (s) await AsyncStorage.setItem(CLAVE_SESION, JSON.stringify(s));
    else await AsyncStorage.removeItem(CLAVE_SESION);
  } catch {
    // sin almacenamiento: la sesión dura mientras la app esté abierta
  }
}

/** Paso 1: Supabase manda un email con el código (y crea la cuenta si es nueva). */
export async function pedirCodigo(config: Config, email: string): Promise<void> {
  await llamarAuth(config, 'otp', { email: normalizarEmail(email), create_user: true });
}

/** Paso 2: comprobamos el código y guardamos la sesión. */
export async function verificarCodigo(config: Config, email: string, codigo: string): Promise<Sesion> {
  const json = await llamarAuth(config, 'verify', { type: 'email', email: normalizarEmail(email), token: codigo });
  const s = sesionDesdeRespuesta(json, Date.now());
  if (!s) throw new ErrorCuenta('El servidor no ha devuelto una sesión válida. Prueba otra vez.');
  await guardar(s);
  return s;
}

async function renovar(config: Config, s: Sesion): Promise<Sesion | null> {
  try {
    const json = await llamarAuth(config, 'token?grant_type=refresh_token', { refresh_token: s.refreshToken });
    const nueva = sesionDesdeRespuesta(json, Date.now());
    if (nueva) await guardar(nueva);
    return nueva;
  } catch (e) {
    // Sesión caducada o revocada: hay que volver a entrar. Sin conexión: seguimos con la que hay.
    if (e instanceof ErrorCuenta && e.status >= 400 && e.status < 500) {
      await guardar(null);
      return null;
    }
    return s;
  }
}

/** La sesión guardada en el móvil, renovada si está a punto de caducar. */
export async function sesionActual(config: Config): Promise<Sesion | null> {
  let s: Sesion | null = null;
  try {
    const v = await AsyncStorage.getItem(CLAVE_SESION);
    s = v ? (JSON.parse(v) as Sesion) : null;
  } catch {
    s = null;
  }
  if (!s || typeof s.refreshToken !== 'string') return null;
  return hayQueRenovar(s, Date.now()) ? renovar(config, s) : s;
}

export async function cerrarSesion(config: Config, s: Sesion | null): Promise<void> {
  if (s) await llamarAuth(config, 'logout', {}, s.accessToken).catch(() => undefined);
  await guardar(null);
}

/** Lee la suscripción del usuario (solo puede ver la suya). */
export async function leerSuscripcion(config: Config, s: Sesion): Promise<Suscripcion | null> {
  let r: Response;
  try {
    r = await fetch(`${base(config)}/rest/v1/suscripciones?select=plan,estado,hasta,modo&limit=1`, {
      headers: { apikey: config.clavePublica, Authorization: `Bearer ${s.accessToken}`, Accept: 'application/json' },
    });
  } catch {
    throw new ErrorCuenta('Sin conexión. Comprueba tu internet.');
  }
  if (!r.ok) throw new ErrorCuenta(`No se ha podido leer tu plan (error ${r.status}).`, r.status);
  const filas = (await r.json()) as Suscripcion[];
  return Array.isArray(filas) && filas.length ? filas[0] : null;
}
