/**
 * CuotasApp · Webhook de Stripe (Supabase Edge Function "stripe-webhook").
 *
 * Stripe llama aquí cuando alguien paga, renueva o cancela. Comprobamos la firma
 * (para que nadie pueda hacerse pasar por Stripe), pedimos a Stripe el estado real
 * de la suscripción y lo guardamos en la tabla public.suscripciones.
 *
 * Secretos (Supabase → Edge Functions → Secrets), NUNCA en el código:
 *   STRIPE_SECRET_KEY      clave secreta de Stripe (sk_test_... en modo prueba)
 *   STRIPE_WEBHOOK_SECRET  secreto de firma del webhook (whsec_...)
 *   PERMITIR_PAGOS_REALES  "si" solo cuando se puedan cobrar pagos reales (sin esto, se ignoran)
 * Supabase ya pone SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.
 *
 * Archivo único y sin librerías, para poder pegarlo en el editor de Supabase.
 */

export type Estado = 'activa' | 'cancelada' | 'impagada' | 'terminada';

export interface FilaSuscripcion {
  plan: 'mensual' | 'anual';
  estado: Estado;
  hasta: string | null;
  modo: 'prueba' | 'real';
  stripe_cliente: string | null;
  stripe_suscripcion: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ID_STRIPE = /^[A-Za-z0-9_]{3,255}$/;
const TOLERANCIA_S = 300;

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function igualesSeguro(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Firma de Stripe: cabecera "t=...,v1=..." = HMAC-SHA256(secreto, "t.cuerpo"). */
export async function firmaValida(cuerpo: string, cabecera: string | null, secreto: string, ahoraS: number): Promise<boolean> {
  if (!cabecera || !secreto) return false;
  const partes = cabecera.split(',').map((p) => p.trim().split('='));
  const t = Number(partes.find(([k]) => k === 't')?.[1]);
  const firmas = partes.filter(([k]) => k === 'v1').map(([, v]) => v ?? '');
  if (!Number.isFinite(t) || !firmas.length || Math.abs(ahoraS - t) > TOLERANCIA_S) return false;
  const clave = await crypto.subtle.importKey('raw', new TextEncoder().encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const esperada = hex(await crypto.subtle.sign('HMAC', clave, new TextEncoder().encode(`${t}.${cuerpo}`)));
  return firmas.some((f) => igualesSeguro(f, esperada));
}

/** Convierte una suscripción de Stripe en nuestra fila. null si no es un plan nuestro. */
export function filaDesdeStripe(sub: Record<string, any>): FilaSuscripcion | null {
  const item = sub?.items?.data?.[0];
  const intervalo = item?.price?.recurring?.interval;
  const plan = intervalo === 'month' ? 'mensual' : intervalo === 'year' ? 'anual' : null;
  if (!plan || typeof sub.id !== 'string') return null;

  let estado: Estado;
  switch (sub.status) {
    case 'active':
    case 'trialing':
      estado = sub.cancel_at_period_end || sub.cancel_at ? 'cancelada' : 'activa';
      break;
    case 'past_due':
    case 'unpaid':
    case 'incomplete':
    case 'paused':
      estado = 'impagada';
      break;
    default: // canceled, incomplete_expired
      estado = 'terminada';
  }
  // Según la versión de la API, el fin del periodo está en la suscripción o en el item
  const fin = sub.current_period_end ?? item?.current_period_end ?? null;
  return {
    plan,
    estado,
    hasta: typeof fin === 'number' ? new Date(fin * 1000).toISOString() : null,
    modo: sub.livemode ? 'real' : 'prueba',
    stripe_cliente: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id ?? null,
    stripe_suscripcion: sub.id,
  };
}

/** Qué suscripción y qué usuario toca cada evento. */
export function queHacer(evento: Record<string, any>): { suscripcion: string; usuario: string | null } | null {
  const o = evento?.data?.object ?? {};
  if (evento?.type === 'checkout.session.completed') {
    if (o.mode !== 'subscription' || typeof o.subscription !== 'string') return null;
    const usuario = typeof o.client_reference_id === 'string' && UUID.test(o.client_reference_id) ? o.client_reference_id.toLowerCase() : null;
    return usuario ? { suscripcion: o.subscription, usuario } : null;
  }
  if (typeof evento?.type === 'string' && evento.type.startsWith('customer.subscription.') && typeof o.id === 'string') {
    return { suscripcion: o.id, usuario: null };
  }
  return null;
}

export interface Entorno {
  stripeKey: string;
  webhookSecret: string;
  supabaseUrl: string;
  supabaseKey: string;
  permitirReales: boolean;
  fetch: typeof fetch;
  ahoraS: () => number;
}

function cabecerasSupabase(clave: string): Record<string, string> {
  const h: Record<string, string> = { apikey: clave, 'Content-Type': 'application/json' };
  if (!clave.startsWith('sb_')) h.Authorization = `Bearer ${clave}`; // clave antigua (JWT)
  return h;
}

function respuesta(status: number, texto: string): Response {
  return new Response(texto, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}

export async function atender(req: Request, e: Entorno): Promise<Response> {
  if (req.method !== 'POST') return respuesta(405, 'solo POST');
  const cuerpo = await req.text();
  if (!(await firmaValida(cuerpo, req.headers.get('stripe-signature'), e.webhookSecret, e.ahoraS()))) {
    return respuesta(400, 'firma no válida');
  }
  let evento: Record<string, any>;
  try {
    evento = JSON.parse(cuerpo);
  } catch {
    return respuesta(400, 'json no válido');
  }
  if (evento.livemode && !e.permitirReales) return respuesta(200, 'ignorado: pagos reales desactivados');

  const tarea = queHacer(evento);
  if (!tarea) return respuesta(200, 'ignorado');
  if (!ID_STRIPE.test(tarea.suscripcion)) return respuesta(200, 'ignorado: id raro');

  // Siempre preguntamos a Stripe el estado actual (los eventos pueden llegar desordenados)
  const r = await e.fetch(`https://api.stripe.com/v1/subscriptions/${tarea.suscripcion}`, {
    headers: { Authorization: `Bearer ${e.stripeKey}` },
  });
  if (!r.ok) return respuesta(502, `stripe respondió ${r.status}`);
  const fila = filaDesdeStripe(await r.json());
  if (!fila) return respuesta(200, 'ignorado: no es un plan de CuotasApp');
  if (fila.modo === 'real' && !e.permitirReales) return respuesta(200, 'ignorado: pagos reales desactivados');

  const base = `${e.supabaseUrl.replace(/\/+$/, '')}/rest/v1/suscripciones`;
  const datos = { ...fila, actualizado_en: new Date(e.ahoraS() * 1000).toISOString() };
  const w = tarea.usuario
    ? await e.fetch(`${base}?on_conflict=user_id`, {
      method: 'POST',
      headers: { ...cabecerasSupabase(e.supabaseKey), Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ user_id: tarea.usuario, ...datos }),
    })
    : await e.fetch(`${base}?stripe_suscripcion=eq.${tarea.suscripcion}`, {
      method: 'PATCH',
      headers: { ...cabecerasSupabase(e.supabaseKey), Prefer: 'return=minimal' },
      body: JSON.stringify(datos),
    });
  if (w.status === 409) return respuesta(200, 'ignorado: ese usuario no existe');
  if (!w.ok) return respuesta(500, `supabase respondió ${w.status}`);
  return respuesta(200, `ok: ${fila.plan} ${fila.estado}`);
}

// En Supabase (Deno) arranca el servidor; en las pruebas (Node) no.
declare const Deno: any;
if (typeof Deno !== 'undefined' && Deno?.serve) {
  Deno.serve((req: Request) => atender(req, {
    stripeKey: Deno.env.get('STRIPE_SECRET_KEY') ?? '',
    webhookSecret: Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '',
    supabaseUrl: Deno.env.get('SUPABASE_URL') ?? '',
    supabaseKey: Deno.env.get('CLAVE_SECRETA_SUPABASE') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '',
    permitirReales: Deno.env.get('PERMITIR_PAGOS_REALES') === 'si',
    fetch,
    ahoraS: () => Math.floor(Date.now() / 1000),
  }));
}
