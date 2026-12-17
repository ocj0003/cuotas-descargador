// Pruebas del webhook de Stripe. Ejecutar: node --test supabase/funciones/stripe-webhook/
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';

import { atender, filaDesdeStripe, firmaValida, queHacer, type Entorno } from './index.ts';

const SECRETO = 'whsec_prueba';
const AHORA = 1_797_520_000;
const USUARIO = '11111111-2222-3333-4444-555555555555';

function firmar(cuerpo: string, t = AHORA, secreto = SECRETO): string {
  return `t=${t},v1=${createHmac('sha256', secreto).update(`${t}.${cuerpo}`).digest('hex')}`;
}

function sub(cambios: Record<string, unknown> = {}, intervalo = 'month') {
  return {
    id: 'sub_123', customer: 'cus_9', status: 'active', livemode: false, cancel_at_period_end: false, cancel_at: null,
    items: { data: [{ current_period_end: AHORA + 30 * 86400, price: { recurring: { interval: intervalo } } }] },
    ...cambios,
  };
}

function peticion(evento: unknown, firma?: string): Request {
  const cuerpo = JSON.stringify(evento);
  return new Request('https://x.supabase.co/functions/v1/stripe-webhook', {
    method: 'POST', body: cuerpo, headers: { 'stripe-signature': firma ?? firmar(cuerpo) },
  });
}

function entorno(respuestaStripe: unknown, statusSupabase = 201, cambios: Partial<Entorno> = {}) {
  const llamadas: { url: string; init?: RequestInit }[] = [];
  const e: Entorno = {
    stripeKey: 'sk_test_x', webhookSecret: SECRETO, supabaseUrl: 'https://x.supabase.co/', supabaseKey: 'sb_secret_x',
    permitirReales: false, ahoraS: () => AHORA,
    fetch: (async (url: string, init?: RequestInit) => {
      llamadas.push({ url, init });
      if (url.startsWith('https://api.stripe.com/')) return new Response(JSON.stringify(respuestaStripe), { status: 200 });
      return new Response(null, { status: statusSupabase });
    }) as typeof fetch,
    ...cambios,
  };
  return { e, llamadas };
}

const PAGO = { type: 'checkout.session.completed', livemode: false, data: { object: { mode: 'subscription', subscription: 'sub_123', client_reference_id: USUARIO } } };

test('firma: buena, falsa, caducada y sin cabecera', async () => {
  const c = '{"a":1}';
  assert.equal(await firmaValida(c, firmar(c), SECRETO, AHORA), true);
  assert.equal(await firmaValida(c, firmar(c, AHORA, 'otro'), SECRETO, AHORA), false);
  assert.equal(await firmaValida(c + ' ', firmar(c), SECRETO, AHORA), false);
  assert.equal(await firmaValida(c, firmar(c, AHORA - 600), SECRETO, AHORA), false);
  assert.equal(await firmaValida(c, null, SECRETO, AHORA), false);
  assert.equal(await firmaValida(c, firmar(c), '', AHORA), false);
});

test('estados de Stripe a nuestros estados', () => {
  assert.deepEqual(filaDesdeStripe(sub()), {
    plan: 'mensual', estado: 'activa', hasta: new Date((AHORA + 30 * 86400) * 1000).toISOString(),
    modo: 'prueba', stripe_cliente: 'cus_9', stripe_suscripcion: 'sub_123',
  });
  assert.equal(filaDesdeStripe(sub({}, 'year'))!.plan, 'anual');
  assert.equal(filaDesdeStripe(sub({ cancel_at_period_end: true }))!.estado, 'cancelada');
  assert.equal(filaDesdeStripe(sub({ status: 'past_due' }))!.estado, 'impagada');
  assert.equal(filaDesdeStripe(sub({ status: 'incomplete' }))!.estado, 'impagada');
  assert.equal(filaDesdeStripe(sub({ status: 'canceled' }))!.estado, 'terminada');
  assert.equal(filaDesdeStripe(sub({ livemode: true }))!.modo, 'real');
  assert.equal(filaDesdeStripe(sub({ current_period_end: AHORA }))!.hasta, new Date(AHORA * 1000).toISOString()); // API antigua
  assert.equal(filaDesdeStripe(sub({}, 'week')), null);
});

test('qué hacer con cada evento', () => {
  assert.deepEqual(queHacer(PAGO), { suscripcion: 'sub_123', usuario: USUARIO });
  assert.equal(queHacer({ ...PAGO, data: { object: { ...PAGO.data.object, client_reference_id: 'no-uuid' } } }), null);
  assert.equal(queHacer({ ...PAGO, data: { object: { ...PAGO.data.object, mode: 'payment' } } }), null);
  assert.deepEqual(queHacer({ type: 'customer.subscription.deleted', data: { object: { id: 'sub_9' } } }), { suscripcion: 'sub_9', usuario: null });
  assert.equal(queHacer({ type: 'invoice.paid', data: { object: {} } }), null);
});

test('pago completado: guarda el plan del usuario', async () => {
  const { e, llamadas } = entorno(sub());
  const r = await atender(peticion(PAGO), e);
  assert.equal(r.status, 200);
  assert.equal(await r.text(), 'ok: mensual activa');
  assert.equal(llamadas[0].url, 'https://api.stripe.com/v1/subscriptions/sub_123');
  assert.equal((llamadas[0].init!.headers as Record<string, string>).Authorization, 'Bearer sk_test_x');
  assert.equal(llamadas[1].url, 'https://x.supabase.co/rest/v1/suscripciones?on_conflict=user_id');
  assert.equal(llamadas[1].init!.method, 'POST');
  const h = llamadas[1].init!.headers as Record<string, string>;
  assert.equal(h.apikey, 'sb_secret_x');
  assert.equal(h.Authorization, undefined); // las claves sb_ no van en Authorization
  const fila = JSON.parse(llamadas[1].init!.body as string);
  assert.equal(fila.user_id, USUARIO);
  assert.equal(fila.plan, 'mensual');
  assert.equal(fila.modo, 'prueba');
});

test('cancelación: actualiza por id de suscripción', async () => {
  const { e, llamadas } = entorno(sub({ status: 'canceled' }), 204);
  const r = await atender(peticion({ type: 'customer.subscription.deleted', livemode: false, data: { object: { id: 'sub_123' } } }), e);
  assert.equal(await r.text(), 'ok: mensual terminada');
  assert.equal(llamadas[1].url, 'https://x.supabase.co/rest/v1/suscripciones?stripe_suscripcion=eq.sub_123');
  assert.equal(llamadas[1].init!.method, 'PATCH');
});

test('firma falsa: no toca nada', async () => {
  const { e, llamadas } = entorno(sub());
  const r = await atender(peticion(PAGO, firmar('otro cuerpo')), e);
  assert.equal(r.status, 400);
  assert.equal(llamadas.length, 0);
});

test('pagos reales ignorados mientras no se permitan', async () => {
  const { e, llamadas } = entorno(sub({ livemode: true }));
  const r = await atender(peticion({ ...PAGO, livemode: true }), e);
  assert.equal(await r.text(), 'ignorado: pagos reales desactivados');
  assert.equal(llamadas.length, 0);
  const otro = entorno(sub({ livemode: true }));
  assert.equal(await (await atender(peticion(PAGO), otro.e)).text(), 'ignorado: pagos reales desactivados'); // el evento dice prueba pero la suscripción es real
  assert.equal(otro.llamadas.length, 1); // solo la consulta a Stripe, nada en Supabase
});

test('usuario inexistente no provoca reintentos; fallo de Supabase sí', async () => {
  assert.equal((await atender(peticion(PAGO), entorno(sub(), 409).e)).status, 200);
  assert.equal((await atender(peticion(PAGO), entorno(sub(), 503).e)).status, 500);
});

test('clave antigua (JWT) también va en Authorization', async () => {
  const { e, llamadas } = entorno(sub(), 201, { supabaseKey: 'eyJhbGciOi.jwt' });
  await atender(peticion(PAGO), e);
  assert.equal((llamadas[1].init!.headers as Record<string, string>).Authorization, 'Bearer eyJhbGciOi.jwt');
});

test('id de suscripción raro no se usa en la URL', async () => {
  const { e, llamadas } = entorno(sub());
  const r = await atender(peticion({ type: 'customer.subscription.updated', livemode: false, data: { object: { id: 'sub_1/../../x' } } }), e);
  assert.equal(await r.text(), 'ignorado: id raro');
  assert.equal(llamadas.length, 0);
});
