# Avisos en el móvil (Web Push)

## Cómo funciona

1. En la app, **Alertas → Notificaciones**: el móvil da permiso y la app guarda su
   "dirección de avisos" y las preferencias en Supabase (`avisos_suscripciones`,
   con las funciones `guardar_aviso` y `borrar_aviso`; la app no puede leer la tabla).
2. Cada vez que se ejecuta **Actualizar cuotas**, `python -m avisos` busca novedades
   (picks nuevos, cambios de cuota, partidos de tus equipos en las próximas 48 h) y
   manda **un aviso por móvil** con lo que cada uno ha elegido.
3. `avisos_enviados.json` apunta lo ya avisado para no repetirlo (se olvida a los 30 días).

## En el iPhone

Hace falta iOS 16.4 o más nuevo y abrir la app **desde el icono de la pantalla de inicio**
(Safari → Compartir → Añadir a pantalla de inicio). Desde Safari no se puede.

## Claves

- `VAPID_PUBLIC_KEY`: pública, la usa la app (secreto de GitHub para "Publicar web").
- `VAPID_PRIVATE_KEY`: **secreta**, solo en los secretos de GitHub (la usa "Actualizar cuotas").
  Nunca en el código, en el chat ni en capturas. Se generan con `npx web-push generate-vapid-keys`.
- Si cambias las claves, los móviles tienen que volver a activar los avisos.
