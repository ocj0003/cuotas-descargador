import AsyncStorage from '@react-native-async-storage/async-storage';

import { CLAVE_SESION, leerSuscripcion, pedirCodigo, sesionActual, verificarCodigo } from '../src/datos/cuenta';
import {
  codigoCompleto, emailValido, hayQueRenovar, limpiarCodigo, mensajeErrorCuenta, nombrePlan, planActivo, sesionDesdeRespuesta,
  type Sesion, type Suscripcion,
} from '../src/logica/cuenta';

jest.mock('@react-native-async-storage/async-storage', () => {
  const datos = new Map<string, string>();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => datos.get(k) ?? null),
      setItem: jest.fn(async (k: string, v: string) => void datos.set(k, v)),
      removeItem: jest.fn(async (k: string) => void datos.delete(k)),
      clear: () => datos.clear(),
    },
  };
});

const CONFIG = { supabaseUrl: 'https://ejemplo.supabase.co/', clavePublica: 'sb_publishable_prueba' };

function respuesta(status: number, cuerpo: unknown): Response {
  return { ok: status >= 200 && status < 300, status, text: async () => JSON.stringify(cuerpo), json: async () => cuerpo } as unknown as Response;
}

const RESP_SESION = { access_token: 'acc', refresh_token: 'ref', expires_in: 3600, user: { id: 'u1', email: 'oscar@ejemplo.com' } };

beforeEach(() => {
  (AsyncStorage as unknown as { clear: () => void }).clear();
  globalThis.fetch = jest.fn() as unknown as typeof fetch;
});

test('email y código', () => {
  expect(emailValido(' Oscar@Gmail.com ')).toBe(true);
  expect(emailValido('oscar@gmail')).toBe(false);
  expect(emailValido('sin arroba.com')).toBe(false);
  expect(limpiarCodigo(' 123 456 ')).toBe('123456');
  expect(limpiarCodigo('12345678901234')).toBe('1234567890');
  expect(codigoCompleto('12345')).toBe(false);
  expect(codigoCompleto('123456')).toBe(true);
  expect(codigoCompleto('12345678')).toBe(true);
});

test('sesión desde la respuesta de Supabase', () => {
  const s = sesionDesdeRespuesta(RESP_SESION, 1000)!;
  expect(s.usuario).toEqual({ id: 'u1', email: 'oscar@ejemplo.com' });
  expect(s.caduca).toBe(1000 + 3600 * 1000);
  expect(sesionDesdeRespuesta({ ...RESP_SESION, expires_at: 2000 }, 0)!.caduca).toBe(2000 * 1000);
  expect(sesionDesdeRespuesta({ access_token: 'a' }, 0)).toBeNull();
  expect(sesionDesdeRespuesta(null, 0)).toBeNull();
  expect(hayQueRenovar(s, 1000)).toBe(false);
  expect(hayQueRenovar(s, s.caduca - 60 * 1000)).toBe(true);
});

test('plan activo según la suscripción', () => {
  const ahora = new Date('2026-12-17T12:00:00Z');
  const base: Suscripcion = { plan: 'mensual', estado: 'activa', hasta: '2027-01-17T12:00:00Z', modo: 'prueba' };
  expect(planActivo(null, ahora)).toBe('free');
  expect(planActivo(base, ahora)).toBe('mensual');
  expect(planActivo({ ...base, plan: 'anual' }, ahora)).toBe('anual');
  expect(planActivo({ ...base, estado: 'cancelada' }, ahora)).toBe('mensual');       // vale hasta la fecha pagada
  expect(planActivo({ ...base, hasta: '2026-12-01T00:00:00Z' }, ahora)).toBe('free'); // ya caducó
  expect(planActivo({ ...base, estado: 'impagada' }, ahora)).toBe('free');
  expect(planActivo({ ...base, estado: 'terminada' }, ahora)).toBe('free');
  expect(nombrePlan('free')).toBe('Gratis');
  expect(nombrePlan('anual')).toBe('PRO anual');
});

test('mensajes de error claros', () => {
  expect(mensajeErrorCuenta(429, { error_code: 'over_email_send_rate_limit' })).toMatch(/demasiados códigos/);
  expect(mensajeErrorCuenta(403, { error_code: 'otp_expired', msg: 'Token has expired or is invalid' })).toMatch(/caducado/);
  expect(mensajeErrorCuenta(400, { error_code: 'email_address_not_authorized' })).toMatch(/envío de emails/);
  expect(mensajeErrorCuenta(400, { error_code: 'email_address_invalid' })).toMatch(/no es válido/);
  expect(mensajeErrorCuenta(502, null)).toMatch(/servidor/);
  expect(mensajeErrorCuenta(418, {})).toMatch(/418/);
});

test('pedir y comprobar el código llaman a Supabase Auth bien', async () => {
  const f = globalThis.fetch as jest.Mock;
  f.mockResolvedValueOnce(respuesta(200, {}));
  await pedirCodigo(CONFIG, ' Oscar@Ejemplo.com ');
  expect(f.mock.calls[0][0]).toBe('https://ejemplo.supabase.co/auth/v1/otp');
  expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ email: 'oscar@ejemplo.com', create_user: true });
  expect(f.mock.calls[0][1].headers.apikey).toBe('sb_publishable_prueba');

  f.mockResolvedValueOnce(respuesta(200, RESP_SESION));
  const s = await verificarCodigo(CONFIG, 'oscar@ejemplo.com', '123456');
  expect(f.mock.calls[1][0]).toBe('https://ejemplo.supabase.co/auth/v1/verify');
  expect(JSON.parse(f.mock.calls[1][1].body)).toEqual({ type: 'email', email: 'oscar@ejemplo.com', token: '123456' });
  expect(s.accessToken).toBe('acc');
  expect(JSON.parse((await AsyncStorage.getItem(CLAVE_SESION))!).refreshToken).toBe('ref');
});

test('un código malo da un error entendible y no guarda sesión', async () => {
  (globalThis.fetch as jest.Mock).mockResolvedValueOnce(respuesta(403, { error_code: 'otp_expired', msg: 'Token has expired or is invalid' }));
  await expect(verificarCodigo(CONFIG, 'a@b.com', '000000')).rejects.toThrow(/caducado/);
  expect(await AsyncStorage.getItem(CLAVE_SESION)).toBeNull();
});

test('la sesión se renueva sola y se borra si el servidor la rechaza', async () => {
  const vieja: Sesion = { accessToken: 'a0', refreshToken: 'r0', caduca: Date.now() - 1000, usuario: { id: 'u1', email: 'x@y.com' } };
  await AsyncStorage.setItem(CLAVE_SESION, JSON.stringify(vieja));
  const f = globalThis.fetch as jest.Mock;
  f.mockResolvedValueOnce(respuesta(200, { ...RESP_SESION, access_token: 'a1', refresh_token: 'r1' }));
  const nueva = await sesionActual(CONFIG);
  expect(f.mock.calls[0][0]).toBe('https://ejemplo.supabase.co/auth/v1/token?grant_type=refresh_token');
  expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ refresh_token: 'r0' });
  expect(nueva!.accessToken).toBe('a1');

  await AsyncStorage.setItem(CLAVE_SESION, JSON.stringify(vieja));
  f.mockResolvedValueOnce(respuesta(400, { error_code: 'refresh_token_not_found' }));
  expect(await sesionActual(CONFIG)).toBeNull();
  expect(await AsyncStorage.getItem(CLAVE_SESION)).toBeNull();
});

test('sin conexión se mantiene la sesión guardada', async () => {
  const vieja: Sesion = { accessToken: 'a0', refreshToken: 'r0', caduca: Date.now() - 1000, usuario: { id: 'u1', email: 'x@y.com' } };
  await AsyncStorage.setItem(CLAVE_SESION, JSON.stringify(vieja));
  (globalThis.fetch as jest.Mock).mockRejectedValueOnce(new TypeError('Failed to fetch'));
  expect((await sesionActual(CONFIG))!.refreshToken).toBe('r0');
});

test('leer la suscripción usa el token del usuario', async () => {
  const s: Sesion = { accessToken: 'tok', refreshToken: 'r', caduca: Date.now() + 3600e3, usuario: { id: 'u1', email: '' } };
  const f = globalThis.fetch as jest.Mock;
  f.mockResolvedValueOnce(respuesta(200, []));
  expect(await leerSuscripcion(CONFIG, s)).toBeNull();
  expect(f.mock.calls[0][0]).toBe('https://ejemplo.supabase.co/rest/v1/suscripciones?select=plan,estado,hasta,modo&limit=1');
  expect(f.mock.calls[0][1].headers.Authorization).toBe('Bearer tok');
  f.mockResolvedValueOnce(respuesta(200, [{ plan: 'anual', estado: 'activa', hasta: null, modo: 'prueba' }]));
  expect((await leerSuscripcion(CONFIG, s))!.plan).toBe('anual');
});
