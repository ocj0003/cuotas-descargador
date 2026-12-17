"""Pruebas de las tablas de avisos (002) y cuentas (003) contra un PostgreSQL de verdad.

Comprueban los permisos: la app (anon / authenticated) no puede leer avisos de otros,
cada usuario solo ve SU suscripción y nadie puede hacerse PRO desde la app.
Necesitan PG_TEST_DSN, como test_historial_bd.py.
"""
import os
from pathlib import Path

import pytest

psycopg = pytest.importorskip("psycopg")
DSN = os.environ.get("PG_TEST_DSN")
pytestmark = pytest.mark.skipif(not DSN, reason="sin PG_TEST_DSN no hay base de datos de pruebas")

RAIZ = Path(__file__).resolve().parent.parent
U1 = "11111111-1111-1111-1111-111111111111"
U2 = "22222222-2222-2222-2222-222222222222"

# Imitación mínima del esquema "auth" que Supabase ya trae
AUTH_FALSO = """
drop schema if exists auth cascade;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable
  as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
"""


@pytest.fixture()
def bd():
    with psycopg.connect(DSN, autocommit=True) as c:
        c.execute("drop table if exists public.suscripciones, public.avisos_suscripciones")
        c.execute("drop function if exists public.guardar_aviso(text, text, text, jsonb), public.borrar_aviso(text)")
        c.execute((RAIZ / "supabase" / "roles_para_pruebas.sql").read_text(encoding="utf-8"))
        c.execute(AUTH_FALSO)
        for m in ("002_avisos.sql", "003_cuentas.sql"):
            sql = (RAIZ / "supabase" / "migraciones" / m).read_text(encoding="utf-8")
            c.execute(sql)
            c.execute(sql)  # se puede ejecutar dos veces sin romper nada
        c.execute("insert into auth.users values (%s), (%s)", (U1, U2))
        c.execute("set role service_role")
        c.execute("insert into public.suscripciones (user_id, plan, estado, hasta) values (%s, 'mensual', 'activa', now() + interval '30 days')", (U1,))
        c.execute("insert into public.suscripciones (user_id, plan, estado, hasta) values (%s, 'anual', 'activa', now() + interval '1 year')", (U2,))
        c.execute("reset role")
    conexion = psycopg.connect(DSN, autocommit=True)
    yield conexion
    conexion.execute("reset role")
    conexion.close()


def como(bd, rol, usuario=None):
    bd.execute("reset role")
    bd.execute("select set_config('request.jwt.claim.sub', %s, false)", (usuario or "",))
    bd.execute(f"set role {rol}")


def falla(bd, sql, valores=None):
    with pytest.raises(psycopg.Error) as e:
        bd.execute(sql, valores)
    return str(e.value)


def test_cada_usuario_solo_ve_su_suscripcion(bd):
    como(bd, "authenticated", U1)
    assert bd.execute("select plan from public.suscripciones").fetchall() == [("mensual",)]
    como(bd, "authenticated", U2)
    assert bd.execute("select plan from public.suscripciones").fetchall() == [("anual",)]


def test_nadie_se_hace_pro_desde_la_app(bd):
    como(bd, "authenticated", U1)
    assert "permission denied" in falla(bd, "update public.suscripciones set plan = 'anual'")
    assert "permission denied" in falla(bd, "insert into public.suscripciones (user_id, plan, estado) values (%s, 'anual', 'activa')", (U1,))
    assert "permission denied" in falla(bd, "delete from public.suscripciones")
    como(bd, "anon")
    assert "permission denied" in falla(bd, "select * from public.suscripciones")


def test_valores_raros_rechazados_y_borrado_en_cascada(bd):
    como(bd, "service_role")
    assert "check" in falla(bd, "update public.suscripciones set plan = 'gratis' where user_id = %s", (U1,))
    assert "check" in falla(bd, "update public.suscripciones set modo = 'otro' where user_id = %s", (U1,))
    bd.execute("reset role")
    bd.execute("delete from auth.users where id = %s", (U2,))
    assert bd.execute("select count(*) from public.suscripciones").fetchone() == (1,)


def test_avisos_la_app_guarda_y_borra_pero_no_lee(bd):
    como(bd, "anon")
    ep = "https://web.push.apple.com/abc"
    clave = "B" * 87
    bd.execute("select public.guardar_aviso(%s, %s, %s, %s::jsonb)", (ep, clave, "a" * 22, '{"umbral": 10}'))
    bd.execute("select public.guardar_aviso(%s, %s, %s, %s::jsonb)", (ep, clave, "a" * 22, '{"umbral": 5}'))  # actualiza
    assert "permission denied" in falla(bd, "select * from public.avisos_suscripciones")
    assert "check" in falla(bd, "select public.guardar_aviso(%s, %s, %s, '{}'::jsonb)", ("https://malo.example.com/x", clave, "a" * 22))
    como(bd, "service_role")
    assert bd.execute("select prefs->>'umbral' from public.avisos_suscripciones").fetchall() == [("5",)]
    como(bd, "anon")
    bd.execute("select public.borrar_aviso(%s)", (ep,))
    como(bd, "service_role")
    assert bd.execute("select count(*) from public.avisos_suscripciones").fetchone() == (0,)
