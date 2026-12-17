"""Publicador del historial inalterable de CuotaClara (Supabase).

Después de que el programa de Rust calcule los picks (cuotas.json):
  1. guarda los picks nuevos en Supabase, antes de que empiecen sus partidos;
  2. apunta el resultado de los picks cuyos partidos ya se jugaron;
  3. guarda una copia en la carpeta registro/ (queda en el historial de git);
  4. comprueba que la cadena de huellas está intacta.
"""
