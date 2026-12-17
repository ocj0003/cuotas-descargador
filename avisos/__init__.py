"""Avisos en el móvil (Web Push): qué avisar a cada usuario y enviárselo.

Se ejecuta en GitHub Actions después del análisis (python -m avisos).
Las suscripciones las guarda la app en Supabase (tabla avisos_suscripciones,
migración 002). Aquí se leen con la clave secreta y se envían los avisos
firmados con la clave VAPID privada (secreto VAPID_PRIVATE_KEY).
"""
