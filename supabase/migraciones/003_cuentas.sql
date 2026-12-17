-- =====================================================================
-- CuotasApp · Cuentas y plan PRO
-- Ejecutar UNA vez en Supabase: SQL Editor -> New query -> pegar -> Run
--
-- Cada usuario (Supabase Auth, entra con email y código) puede LEER solo
-- su propia fila. Nadie puede escribirla desde la app: la escribirá el
-- servidor (con la clave secreta) cuando Stripe confirme un pago.
-- =====================================================================

create table if not exists public.suscripciones (
  user_id             uuid primary key references auth.users (id) on delete cascade,
  plan                text not null check (plan in ('mensual', 'anual')),
  estado              text not null check (estado in ('activa', 'cancelada', 'impagada', 'terminada')),
  hasta               timestamptz,
  modo                text not null default 'prueba' check (modo in ('prueba', 'real')),
  stripe_cliente      text,
  stripe_suscripcion  text unique,
  actualizado_en      timestamptz not null default now()
);

alter table public.suscripciones enable row level security;

drop policy if exists "cada usuario ve su suscripcion" on public.suscripciones;
create policy "cada usuario ve su suscripcion" on public.suscripciones
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- la app solo puede leer (y solo su fila, por la política de arriba)
revoke all on public.suscripciones from anon, authenticated;
grant select on public.suscripciones to authenticated;
grant select, insert, update, delete on public.suscripciones to service_role;
