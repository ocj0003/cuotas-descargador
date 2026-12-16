-- =====================================================================
--  CuotasApp · Historial de picks inalterable
--
--  Reglas que impone la propia base de datos (no depende de la app):
--   1. Un pick solo se puede guardar ANTES de que empiece su partido.
--      La hora la pone la base de datos (no se puede falsear).
--   2. Un pick por partido.
--   3. Cada pick lleva la huella (SHA-256) del anterior: si alguien cambiara
--      un pick antiguo, la cadena de huellas dejaría de cuadrar.
--   4. Nadie puede modificar ni borrar picks ni resultados.
--   5. El resultado se guarda aparte, solo después del partido, y atado
--      a la huella exacta del pick.
--   6. Cualquiera puede leer; solo el programa (service_role) puede escribir.
--
--  Se ejecuta una vez en Supabase: SQL Editor -> pegar -> Run.
-- =====================================================================

-- ---------------------------------------------------------------------
--  Picks
-- ---------------------------------------------------------------------
create table if not exists public.picks (
    id             bigint generated always as identity primary key,
    creado_en      timestamptz not null default now(),
    canonico       text not null,          -- el pick tal como se firmó (JSON canónico)
    hash_anterior  text,                   -- huella del pick anterior (null en el primero)
    hash           text not null unique,   -- sha256(hash_anterior + salto de línea + canonico)
    -- columnas que la base de datos saca de "canonico" (para consultar fácil)
    id_partido     text not null unique,
    fecha_partido  timestamptz not null,
    liga           text not null,
    local          text not null,
    visitante      text not null,
    local_fd       text,
    visitante_fd   text,
    texto          text not null,
    categoria      text not null,
    cuota          numeric(7,3) not null check (cuota > 1),
    casa           text not null,
    probabilidad   numeric(5,1) not null check (probabilidad between 0 and 100),
    valor          numeric(6,1) not null,
    modelo         text not null,
    apuesta        jsonb not null,
    detalle        jsonb,                  -- datos de "Por qué este pick" (no forman parte de la huella)
    constraint publicado_antes_del_partido check (creado_en < fecha_partido)
);

create or replace function public.picks_preparar() returns trigger
language plpgsql as $$
declare
    j jsonb;
    anterior text;
begin
    -- Un pick detrás de otro, para que la cadena de huellas no se cruce
    perform pg_advisory_xact_lock(hashtext('cuotasapp_picks'));

    j := new.canonico::jsonb;
    if j ->> 'id_partido' is null or j ->> 'fecha' is null or j ->> 'texto' is null
       or j ->> 'cuota' is null or j -> 'apuesta' is null then
        raise exception 'Pick incompleto: faltan datos obligatorios';
    end if;

    -- La hora la pone la base de datos, nunca el que inserta
    new.creado_en     := now();
    new.id_partido    := j ->> 'id_partido';
    new.fecha_partido := (j ->> 'fecha')::timestamptz;
    new.liga          := j ->> 'liga';
    new.local         := j ->> 'local';
    new.visitante     := j ->> 'visitante';
    new.local_fd      := j ->> 'local_fd';
    new.visitante_fd  := j ->> 'visitante_fd';
    new.texto         := j ->> 'texto';
    new.categoria     := j ->> 'categoria';
    new.cuota         := (j ->> 'cuota')::numeric;
    new.casa          := j ->> 'casa';
    new.probabilidad  := (j ->> 'probabilidad')::numeric;
    new.valor         := (j ->> 'valor')::numeric;
    new.modelo        := j ->> 'modelo';
    new.apuesta       := j -> 'apuesta';

    select p.hash into anterior from public.picks p order by p.id desc limit 1;
    new.hash_anterior := anterior;
    new.hash := encode(sha256(convert_to(coalesce(anterior, '') || E'\n' || new.canonico, 'UTF8')), 'hex');
    return new;
end $$;

drop trigger if exists picks_preparar on public.picks;
create trigger picks_preparar before insert on public.picks
    for each row execute function public.picks_preparar();

-- ---------------------------------------------------------------------
--  Resultados (acierto / fallo / nulo)
-- ---------------------------------------------------------------------
create table if not exists public.resultados (
    id               bigint generated always as identity primary key,
    creado_en        timestamptz not null default now(),
    canonico         text not null,
    hash_anterior    text,
    hash             text not null unique,
    pick_id          bigint not null unique references public.picks (id),
    hash_pick        text not null,
    estado           text not null check (estado in ('acierto', 'fallo', 'nulo')),
    goles_local      numeric,
    goles_visitante  numeric,
    beneficio        numeric(7,3) not null   -- apostando 1 unidad: cuota - 1, -1 o 0
);

create or replace function public.resultados_preparar() returns trigger
language plpgsql as $$
declare
    j jsonb;
    p public.picks;
    anterior text;
begin
    perform pg_advisory_xact_lock(hashtext('cuotasapp_resultados'));

    j := new.canonico::jsonb;
    select * into p from public.picks where id_partido = j ->> 'id_partido';
    if not found then
        raise exception 'No existe ningún pick para el partido %', j ->> 'id_partido';
    end if;
    if p.hash is distinct from j ->> 'hash_pick' then
        raise exception 'La huella del pick no coincide: el resultado no corresponde a ese pick';
    end if;
    if now() < p.fecha_partido then
        raise exception 'El partido todavía no ha empezado: no puede tener resultado';
    end if;

    new.creado_en       := now();
    new.pick_id         := p.id;
    new.hash_pick       := p.hash;
    new.estado          := j ->> 'estado';
    new.goles_local     := (j ->> 'goles_local')::numeric;
    new.goles_visitante := (j ->> 'goles_visitante')::numeric;
    new.beneficio       := case new.estado when 'acierto' then p.cuota - 1 when 'fallo' then -1 else 0 end;

    select r.hash into anterior from public.resultados r order by r.id desc limit 1;
    new.hash_anterior := anterior;
    new.hash := encode(sha256(convert_to(coalesce(anterior, '') || E'\n' || new.canonico, 'UTF8')), 'hex');
    return new;
end $$;

drop trigger if exists resultados_preparar on public.resultados;
create trigger resultados_preparar before insert on public.resultados
    for each row execute function public.resultados_preparar();

-- ---------------------------------------------------------------------
--  Prohibido modificar o borrar (para todos)
-- ---------------------------------------------------------------------
create or replace function public.prohibido_modificar() returns trigger
language plpgsql as $$
begin
    raise exception 'El historial de CuotasApp no se puede modificar ni borrar (%)', tg_op;
end $$;

drop trigger if exists picks_inalterable on public.picks;
create trigger picks_inalterable before update or delete on public.picks
    for each row execute function public.prohibido_modificar();
drop trigger if exists picks_sin_vaciar on public.picks;
create trigger picks_sin_vaciar before truncate on public.picks
    for each statement execute function public.prohibido_modificar();

drop trigger if exists resultados_inalterable on public.resultados;
create trigger resultados_inalterable before update or delete on public.resultados
    for each row execute function public.prohibido_modificar();
drop trigger if exists resultados_sin_vaciar on public.resultados;
create trigger resultados_sin_vaciar before truncate on public.resultados
    for each statement execute function public.prohibido_modificar();

-- ---------------------------------------------------------------------
--  Vistas para la app
-- ---------------------------------------------------------------------
create or replace view public.historial with (security_invoker = true) as
select p.id, p.creado_en, p.id_partido, p.fecha_partido, p.liga, p.local, p.visitante,
       p.texto, p.categoria, p.cuota, p.casa, p.probabilidad, p.valor, p.modelo,
       p.detalle, p.hash,
       coalesce(r.estado, 'pendiente') as estado,
       r.goles_local, r.goles_visitante, r.beneficio,
       r.creado_en as comprobado_en
from public.picks p
left join public.resultados r on r.pick_id = p.id;

create or replace view public.estadisticas with (security_invoker = true) as
select count(*)                                              as picks,
       count(*) filter (where estado = 'acierto')            as aciertos,
       count(*) filter (where estado = 'fallo')              as fallos,
       count(*) filter (where estado = 'nulo')               as nulos,
       count(*) filter (where estado = 'pendiente')          as pendientes,
       coalesce(sum(beneficio), 0)                           as beneficio_unidades,
       -- yield: beneficio por cada unidad apostada (con 1 u por pick es igual que el ROI)
       round(100.0 * sum(beneficio) / nullif(count(*) filter (where estado in ('acierto', 'fallo')), 0), 1)
                                                             as yield_pct,
       round(100.0 * count(*) filter (where estado = 'acierto')
             / nullif(count(*) filter (where estado in ('acierto', 'fallo')), 0), 1)
                                                             as acierto_pct,
       round(avg(cuota), 2)                                  as cuota_media,
       round(avg(probabilidad), 1)                           as probabilidad_media
from public.historial;

create or replace view public.estadisticas_por_categoria with (security_invoker = true) as
select categoria,
       count(*)                                              as picks,
       count(*) filter (where estado = 'acierto')            as aciertos,
       count(*) filter (where estado = 'fallo')              as fallos,
       coalesce(sum(beneficio), 0)                           as beneficio_unidades,
       round(100.0 * sum(beneficio) / nullif(count(*) filter (where estado in ('acierto', 'fallo')), 0), 1)
                                                             as yield_pct
from public.historial
group by categoria;

-- ---------------------------------------------------------------------
--  Permisos: todos leen, nadie de fuera escribe
-- ---------------------------------------------------------------------
alter table public.picks enable row level security;
alter table public.resultados enable row level security;

drop policy if exists "lectura publica" on public.picks;
create policy "lectura publica" on public.picks for select to anon, authenticated using (true);
drop policy if exists "lectura publica" on public.resultados;
create policy "lectura publica" on public.resultados for select to anon, authenticated using (true);

revoke insert, update, delete, truncate on public.picks, public.resultados from anon, authenticated;
grant select on public.picks, public.resultados to anon, authenticated;
grant select on public.historial, public.estadisticas, public.estadisticas_por_categoria to anon, authenticated;

-- El programa (clave secreta = service_role) solo puede LEER y AÑADIR.
-- Se da aquí explícitamente para no depender de la opción
-- "Grant API access to new tables automatically" del proyecto.
grant usage on schema public to anon, authenticated, service_role;
grant select, insert on public.picks, public.resultados to service_role;
revoke update, delete, truncate on public.picks, public.resultados from service_role;
grant select on public.historial, public.estadisticas, public.estadisticas_por_categoria to service_role;
