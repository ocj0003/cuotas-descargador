/** Preferencias de alertas, guardadas en el móvil (no salen de él). */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

import { leerPrefs, PREFS_INICIALES, type PrefsAlertas } from '../logica/alertas';

const CLAVE = 'cuotasapp:alertas:v1';

export function usePrefsAlertas(): [PrefsAlertas, (cambio: Partial<PrefsAlertas>) => void] {
  const [prefs, setPrefs] = useState<PrefsAlertas>(PREFS_INICIALES);

  useEffect(() => {
    AsyncStorage.getItem(CLAVE)
      .then((v) => v && setPrefs(leerPrefs(JSON.parse(v))))
      .catch(() => undefined);  // sin almacenamiento se usan las de siempre
  }, []);

  const cambiar = useCallback((cambio: Partial<PrefsAlertas>) => {
    setPrefs((p) => {
      const nuevas = { ...p, ...cambio };
      AsyncStorage.setItem(CLAVE, JSON.stringify(nuevas)).catch(() => undefined);
      return nuevas;
    });
  }, []);

  return [prefs, cambiar];
}
