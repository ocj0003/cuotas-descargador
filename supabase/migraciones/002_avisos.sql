-- =====================================================================
-- CuotasApp · Avisos en el móvil (Web Push)
-- Ejecutar UNA vez en Supabase: SQL Editor -> New query -> pegar -> Run
--
-- La app guarda aquí la "dirección de avisos" de cada móvil que activa
-- las notificaciones, con sus preferencias (umbral, picks, equipos).
-- Nadie puede LEER esta tabla desde la app: solo guardar o borrar SU
-- suscripción con las dos funciones de abajo. GitHub Actions la lee con
-- la clave secreta para enviar los avisos.
-- =====================================================================

create table if not exists public.avisos_suscripciones (
  endpoint       text primary key,
  p256dh         text not null,
  auth           text not null,
  prefs          jsonb not null default '{}'::jsonb,
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  -- solo servicios de avisos de Apple, Google, Mozilla y Microsoft
  constraint endpoint_de_avisos check (
    length(endpoint) <= 1000 and
    endpoint ~ '^https://(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)/'
  ),
  constraint claves_razonables check (length(p256dh) between 40 and 200 and length(auth) between 10 and 100),
  constraint prefs_pequenas check (jsonb_typeof(prefs) = 'object' and pg_column_size(prefs) < 4000)
);

alter table public.avisos_suscripciones enable row level security;
-- sin políticas: la app (anon) no puede leer ni tocar la tabla directamente
revoke all on public.avisos_suscripciones from anon, authenticated;
grant select, delete on public.avisos_suscripciones to service_role;

-- Guardar o actualizar MI suscripción (la app la llama al activar avisos o cambiar preferencias)
create or replace function public.guardar_aviso(p_endpoint text, p_p256dh text, p_auth text, p_prefs jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.avisos_suscripciones (endpoint, p256dh, auth, prefs)
  values (p_endpoint, p_p256dh, p_auth, coalesce(p_prefs, '{}'::jsonb))
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh, auth = excluded.auth, prefs = excluded.prefs, actualizado_en = now();
$$;

-- Borrar MI suscripción (al desactivar los avisos). Hay que saber el endpoint, que solo tiene ese móvil.
create or replace function public.borrar_aviso(p_endpoint text)
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.avisos_suscripciones where endpoint = p_endpoint;
$$;

revoke all on function public.guardar_aviso(text, text, text, jsonb) from public;
revoke all on function public.borrar_aviso(text) from public;
grant execute on function public.guardar_aviso(text, text, text, jsonb) to anon, authenticated;
grant execute on function public.borrar_aviso(text) to anon, authenticated;
