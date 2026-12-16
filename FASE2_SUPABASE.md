# Fase 2 · Historial inalterable en Supabase

Cada pick se guarda en Supabase **antes de su partido**, con su hora y una huella (SHA-256)
encadenada con el pick anterior. Nadie puede modificarlo ni borrarlo después, tampoco el programa.
Cuando el partido termina, el resultado (acierto o fallo) se guarda aparte, atado a la huella del pick.

## Qué hay en el repositorio

| Archivo | Qué hace |
|---|---|
| `supabase/migraciones/001_historial_inalterable.sql` | Crea las tablas, las protecciones y las vistas (`historial`, `estadisticas`, `estadisticas_por_categoria`) |
| `publicador/` | Programa en Python que, después de Rust, guarda los picks nuevos, apunta los resultados y verifica la cadena |
| `registro/picks.jsonl` y `registro/resultados.jsonl` | Copia de todo el historial dentro de git (la crea el publicador) |
| `tests/test_historial_bd.py` | Pruebas contra un PostgreSQL de verdad: intentan modificar, borrar, hacer trampa… y todo falla |

## Protecciones

| Regla | La impone |
|---|---|
| Solo se publica antes del partido (y la hora la pone la base de datos) | Restricción + trigger en PostgreSQL |
| Un pick por partido | Clave única |
| No se puede modificar, borrar ni vaciar | Triggers (también para el programa) |
| El resultado solo después del partido y del pick exacto | Trigger que comprueba hora y huella |
| La app solo puede leer | Row Level Security + permisos |
| Si alguien con acceso total cambia algo, se nota | Cadena de huellas + copia en git que el publicador compara en cada ejecución |

## Puesta en marcha (una sola vez)

1. Entra en **supabase.com** → **Start your project** → inicia sesión con **GitHub**.
2. **New project**: nombre `cuotasapp`, contraseña de la base de datos con **Generate a password** (guárdala), región de Europa. Pulsa **Create new project** y espera a que termine.
3. Menú de la izquierda → **SQL Editor** → **New query**. Pega todo el archivo `supabase/migraciones/001_historial_inalterable.sql` y pulsa **Run**. Tiene que poner *Success. No rows returned*.
4. Menú de la izquierda → **Table Editor**: tienen que aparecer `picks` y `resultados` (vacías).
5. Copia dos datos de **Project Settings** (rueda dentada):
   - la **URL del proyecto** (`https://xxxxxxxx.supabase.co`);
   - en **API Keys**, la **Secret key** (`sb_secret_...`). **Es secreta:** no la pegues en la app, ni en el código, ni en capturas.
6. En GitHub → tu repositorio → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**. Crea dos:
   - `SUPABASE_URL` = la URL del proyecto
   - `SUPABASE_SECRET_KEY` = la Secret key
7. **Actions** → **Actualizar cuotas** → **Run workflow**. En el paso *Guardar los picks en el historial inalterable* tiene que salir:
   ```
   === HISTORIAL INALTERABLE (Supabase) ===
      ✅ Publicado: ...
   🔒 Cadena de huellas verificada.
   ```
   y en el repositorio aparecerá la carpeta `registro/`.

Mientras no estén los secretos, el publicador solo avisa y no hace nada: lo demás funciona igual.

## Límites conocidos

- El dueño del proyecto de Supabase podría desactivar las protecciones desde el panel. No podría hacerlo sin que se note: la cadena de huellas y la copia de git lo delatan (lo comprueba `test_detecta_trampa_del_administrador`).
- Los resultados se apuntan en la siguiente ejecución programada después del partido, cuando football-data ya lo tiene.
- `historial.json` (el de Rust) sigue funcionando igual. La app pasará a leer de Supabase en la Fase 3.
