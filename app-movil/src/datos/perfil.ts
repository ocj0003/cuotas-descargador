/** Perfil local: tu nombre y desde cuándo usas la app. Se guarda solo en el móvil (la cuenta, si entras con email, va aparte). */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

const CLAVE = 'cuotasapp:perfil:v1';

/** Todo lo que la app guarda en el móvil (para poder borrarlo). */
export const CLAVES_LOCALES = ['cuotasapp:perfil:v1', 'cuotasapp:alertas:v1', 'cuotasapp:mayor18', 'cuotasapp:datos:v1', 'cuotasapp:sesion:v1'];

export interface Perfil {
  nombre: string;
  desde: string | null;  // fecha ISO del primer uso
}

export function usePerfil(): [Perfil, (nombre: string) => void] {
  const [perfil, setPerfil] = useState<Perfil>({ nombre: '', desde: null });

  useEffect(() => {
    AsyncStorage.getItem(CLAVE)
      .then((v) => {
        const g = v ? (JSON.parse(v) as Partial<Perfil>) : {};
        const p: Perfil = { nombre: typeof g.nombre === 'string' ? g.nombre : '', desde: typeof g.desde === 'string' ? g.desde : new Date().toISOString() };
        setPerfil(p);
        if (!g.desde) AsyncStorage.setItem(CLAVE, JSON.stringify(p)).catch(() => undefined);
      })
      .catch(() => setPerfil({ nombre: '', desde: new Date().toISOString() }));
  }, []);

  const cambiarNombre = useCallback((nombre: string) => {
    setPerfil((p) => {
      const nuevo = { ...p, nombre: nombre.trim().slice(0, 40) };
      AsyncStorage.setItem(CLAVE, JSON.stringify(nuevo)).catch(() => undefined);
      return nuevo;
    });
  }, []);

  return [perfil, cambiarNombre];
}

export async function borrarDatosLocales(): Promise<void> {
  await AsyncStorage.multiRemove(CLAVES_LOCALES);
}
