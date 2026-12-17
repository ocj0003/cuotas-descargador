# Cuentas (entrar con email y código)

La app no tiene contraseñas: escribes tu email, te llega un código y lo escribes en la app
(Supabase Auth). La sesión se guarda solo en el móvil.

## Qué se guarda en el servidor

- `auth.users` (lo gestiona Supabase): tu email.
- `public.suscripciones` (migración `003_cuentas.sql`): tu plan (mensual/anual), su estado y hasta cuándo.
  Cada usuario solo puede **leer su fila**. Nadie puede escribirla desde la app:
  la escribirá el servidor cuando Stripe confirme un pago (fase B).

## Configuración en Supabase (una vez)

1. **SQL Editor**: ejecutar `supabase/migraciones/003_cuentas.sql`.
2. **Envío de emails (SMTP propio)**: el servidor de emails que trae Supabase solo envía a los
   miembros del equipo y 2 emails por hora, y no deja cambiar el texto de los emails.
   Se usa Brevo (plan gratuito, 300 emails al día):
   Authentication → Emails → SMTP Settings → Enable custom SMTP
   - Host `smtp-relay.brevo.com`, puerto `587`
   - Username: el "SMTP login" de Brevo; Password: una **SMTP key** de Brevo (no la API key)
   - La clave SMTP solo va en Supabase. Nunca en el código, el chat ni capturas.
3. **Plantillas** (Authentication → Emails → Templates): en **Confirm signup** y **Magic link**
   el email tiene que llevar el código `{{ .Token }}`:

   Asunto: `Tu código de CuotasApp: {{ .Token }}`

   ```html
   <h2>Tu código para entrar en CuotasApp</h2>
   <p style="font-size:28px;font-weight:bold;letter-spacing:6px">{{ .Token }}</p>
   <p>Escríbelo en la app. Caduca en 1 hora.</p>
   <p>Si no lo has pedido tú, ignora este email.</p>
   ```
