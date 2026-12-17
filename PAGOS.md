# Pagos (Stripe, modo prueba)

**Mientras no esté hecha la consulta legal (venta de pronósticos) y el alta de autónomo, SOLO modo prueba.**
La app solo acepta enlaces `test_...` y el webhook ignora pagos reales salvo que
el secreto `PERMITIR_PAGOS_REALES` valga `si`.

## Cómo funciona

1. En la pantalla PRO, el botón abre un **enlace de pago de Stripe** con
   `client_reference_id` = id del usuario (Supabase Auth) y su email.
2. Al pagar, Stripe llama al webhook `supabase/funciones/stripe-webhook` (Supabase Edge Function).
   Comprueba la firma, pregunta a Stripe el estado de la suscripción y lo guarda en
   `public.suscripciones` (mensual/anual, activa/cancelada/impagada/terminada, hasta cuándo).
3. La app lee su fila (cada usuario solo la suya) y enseña PRO. Al volver a la app se vuelve a mirar.
4. "Gestionar o cancelar" abre el portal de cliente de Stripe.

## Configuración

| Dónde | Qué | ¿Secreto? |
|---|---|---|
| Supabase → Edge Functions → Secrets | `STRIPE_SECRET_KEY` (sk_test_...) | **Sí** |
| Supabase → Edge Functions → Secrets | `STRIPE_WEBHOOK_SECRET` (whsec_...) | **Sí** |
| GitHub → Secrets | `STRIPE_LINK_MENSUAL`, `STRIPE_LINK_ANUAL` (buy.stripe.com/test_...) | No (públicos) |
| GitHub → Secrets | `STRIPE_PORTAL` (billing.stripe.com/p/login/test_...) | No (público) |

Webhook en Stripe: `https://rkhfdtfnrnucntwqyxzh.supabase.co/functions/v1/stripe-webhook`, con los eventos
`checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated` y
`customer.subscription.deleted`. En Supabase, la función va **sin** "Verify JWT" (Stripe no manda JWT;
la seguridad es la firma).

Pruebas: `node --test supabase/funciones/stripe-webhook/index.test.ts`
