/**
 * Avisos en el móvil (Web Push). Solo funcionan en la versión web de la app:
 *  - iPhone (iOS 16.4 o más nuevo): con la app añadida a la pantalla de inicio y abierta desde el icono.
 *  - Android y ordenador: en Chrome, Edge o Firefox.
 * Al activarlos se guarda en Supabase la "dirección de avisos" de este móvil y sus preferencias
 * (función guardar_aviso). Los avisos los envía GitHub Actions al actualizar las cuotas.
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { PrefsAlertas } from '../logica/alertas';
import type { Config } from './api';

export type EstadoAvisos =
  | 'no-soportado'    // este navegador o la app nativa no pueden
  | 'instalar'        // iPhone: hay que abrirla desde el icono de la pantalla de inicio
  | 'sin-configurar'  // falta la clave pública de avisos (VAPID) o Supabase
  | 'denegado'        // el usuario bloqueó las notificaciones
  | 'apagado'
  | 'activo';

export interface Entorno {
  web: boolean;
  serviceWorker: boolean;
  push: boolean;
  notificaciones: boolean;
  iphone: boolean;
  instalada: boolean;       // abierta desde el icono (modo app)
  permiso: 'default' | 'granted' | 'denied';
  configurada: boolean;
  suscrito: boolean;
}

/** Qué estado enseñar según lo que permite este móvil (función pura, para las pruebas). */
export function diagnostico(e: Entorno): EstadoAvisos {
  if (!e.web) return 'no-soportado';
  if (e.iphone && !e.instalada) return 'instalar';
  if (!e.serviceWorker || !e.push || !e.notificaciones) return e.iphone ? 'instalar' : 'no-soportado';
  if (!e.configurada) return 'sin-configurar';
  if (e.permiso === 'denied') return 'denegado';
  return e.permiso === 'granted' && e.suscrito ? 'activo' : 'apagado';
}

/** La clave VAPID pública viene en base64url; el navegador la quiere en bytes. */
export function base64UrlABytes(b64: string): Uint8Array<ArrayBuffer> {
  const relleno = '='.repeat((4 - (b64.length % 4)) % 4);
  const s = atob((b64 + relleno).replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
  return bytes;
}

const VAPID = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? '';

function ruta(): string {
  const base = (Constants.expoConfig?.experiments as { baseUrl?: string } | undefined)?.baseUrl ?? '';
  return `${base.replace(/\/+$/, '')}/`;
}

async function registro(): Promise<ServiceWorkerRegistration> {
  return navigator.serviceWorker.register(`${ruta()}sw.js`, { scope: ruta() });
}

async function suscripcionActual(): Promise<PushSubscription | null> {
  if (Platform.OS !== 'web' || !('serviceWorker' in navigator)) return null;
  const r = await navigator.serviceWorker.getRegistration(ruta());
  return r ? r.pushManager.getSubscription() : null;
}

export async function estadoAvisos(config: Config | null): Promise<EstadoAvisos> {
  const web = Platform.OS === 'web' && typeof window !== 'undefined';
  const ua = web ? navigator.userAgent : '';
  const iphone = /iPhone|iPad|iPod/.test(ua) || (web && /Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const instalada = web && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);
  let suscrito = false;
  try { suscrito = !!(await suscripcionActual()); } catch { /* sin acceso: se trata como apagado */ }
  return diagnostico({
    web, iphone, instalada: !!instalada,
    serviceWorker: web && 'serviceWorker' in navigator,
    push: web && 'PushManager' in window,
    notificaciones: web && 'Notification' in window,
    permiso: web && 'Notification' in window ? Notification.permission : 'default',
    configurada: !!VAPID && !!config,
    suscrito,
  });
}

async function llamar(config: Config, funcion: string, cuerpo: object): Promise<void> {
  const r = await fetch(`${config.supabaseUrl.replace(/\/+$/, '')}/rest/v1/rpc/${funcion}`, {
    method: 'POST',
    headers: { apikey: config.clavePublica, 'Content-Type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
  if (!r.ok) throw new Error(`No se ha podido guardar (${r.status}).`);
}

async function guardar(config: Config, s: PushSubscription, prefs: PrefsAlertas): Promise<void> {
  const j = s.toJSON();
  await llamar(config, 'guardar_aviso', {
    p_endpoint: s.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_prefs: prefs,
  });
}

/** Hay que llamarla directamente al pulsar (el iPhone solo pide permiso si lo pide un toque). */
export async function activarAvisos(config: Config, prefs: PrefsAlertas): Promise<EstadoAvisos> {
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') return permiso === 'denied' ? 'denegado' : 'apagado';
  const r = await registro();
  await navigator.serviceWorker.ready;
  const s = (await r.pushManager.getSubscription())
    ?? (await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlABytes(VAPID) }));
  await guardar(config, s, prefs);
  // Aviso de prueba en este momento: confirma que el móvil los enseña
  await r.showNotification('Avisos activados', { body: 'Te avisaremos de lo que has elegido en Alertas.', icon: `${ruta()}apple-touch-icon.png` });
  return 'activo';
}

export async function desactivarAvisos(config: Config): Promise<EstadoAvisos> {
  const s = await suscripcionActual();
  if (s) {
    await llamar(config, 'borrar_aviso', { p_endpoint: s.endpoint }).catch(() => undefined);
    await s.unsubscribe();
  }
  return 'apagado';
}

/** Si los avisos están activos, guarda las preferencias nuevas para que lleguen solo los que quieres. */
export async function sincronizarAvisos(config: Config, prefs: PrefsAlertas): Promise<void> {
  const s = await suscripcionActual();
  if (s) await guardar(config, s, prefs);
}
