/** Descarga los datos una vez, los comparte con todas las pantallas y guarda la última copia buena. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { cargarDatos, type Config } from './api';
import type { Datos } from './tipos';

const CLAVE_CACHE = 'cuotasapp:datos:v1';

export const MODO_DEMO = process.env.EXPO_PUBLIC_MODO_DEMO === '1';
export const CONFIG: Config | null =
  process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY
    ? { supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL, clavePublica: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY }
    : null;

interface EstadoDatos {
  datos: Datos | null;
  cargando: boolean;
  error: string | null;
  desdeCache: boolean;
  recargar: () => Promise<void>;
}

const Contexto = createContext<EstadoDatos | null>(null);

export function DatosProvider({ children }: { children: ReactNode }) {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [desdeCache, setDesdeCache] = useState(false);

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      if (MODO_DEMO) {
        setDatos(require('./demo.json') as Datos);
        setDesdeCache(false);
        return;
      }
      if (!CONFIG) throw new Error('La app no está configurada: falta el archivo .env con los datos de Supabase.');
      const nuevos = await cargarDatos(CONFIG);
      setDatos(nuevos);
      setDesdeCache(false);
      try {
        await AsyncStorage.setItem(CLAVE_CACHE, JSON.stringify(nuevos));
      } catch {
        // sin almacenamiento la app funciona igual
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los datos.');
      // Sin conexión: enseñamos la última copia buena, avisando de que es antigua
      try {
        const guardado = await AsyncStorage.getItem(CLAVE_CACHE);
        if (guardado) {
          setDatos((d) => d ?? (JSON.parse(guardado) as Datos));
          setDesdeCache(true);
        }
      } catch {
        // nada que hacer
      }
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  const valor = useMemo(() => ({ datos, cargando, error, desdeCache, recargar }), [datos, cargando, error, desdeCache, recargar]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useDatos(): EstadoDatos {
  const c = useContext(Contexto);
  if (!c) throw new Error('useDatos debe usarse dentro de DatosProvider');
  return c;
}
