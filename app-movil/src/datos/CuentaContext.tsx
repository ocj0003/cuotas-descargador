/** Estado de la cuenta compartido por todas las pantallas: quién ha entrado y qué plan tiene. */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { planActivo, type ClavePlan, type Sesion, type Suscripcion } from '../logica/cuenta';
import { cerrarSesion, leerSuscripcion, pedirCodigo, sesionActual, verificarCodigo } from './cuenta';
import { CONFIG } from './DatosContext';

interface EstadoCuenta {
  estado: 'no-disponible' | 'cargando' | 'fuera' | 'dentro';
  sesion: Sesion | null;
  suscripcion: Suscripcion | null;
  plan: ClavePlan;
  errorPlan: string | null;
  pedir: (email: string) => Promise<void>;
  entrar: (email: string, codigo: string) => Promise<void>;
  salir: () => Promise<void>;
  actualizar: () => Promise<void>;
}

const Contexto = createContext<EstadoCuenta | null>(null);

export function CuentaProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoCuenta['estado']>(CONFIG ? 'cargando' : 'no-disponible');
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [suscripcion, setSuscripcion] = useState<Suscripcion | null>(null);
  const [errorPlan, setErrorPlan] = useState<string | null>(null);

  const cargarPlan = useCallback(async (s: Sesion) => {
    if (!CONFIG) return;
    try {
      setSuscripcion(await leerSuscripcion(CONFIG, s));
      setErrorPlan(null);
    } catch (e) {
      setErrorPlan(e instanceof Error ? e.message : 'No se ha podido leer tu plan.');
    }
  }, []);

  const actualizar = useCallback(async () => {
    if (!CONFIG) return;
    const s = await sesionActual(CONFIG);
    setSesion(s);
    setEstado(s ? 'dentro' : 'fuera');
    if (s) await cargarPlan(s);
    else setSuscripcion(null);
  }, [cargarPlan]);

  useEffect(() => {
    actualizar();
  }, [actualizar]);

  // Al volver a la app (por ejemplo, después de pagar) miramos otra vez el plan, como mucho cada 10 s
  const ultima = useRef(0);
  useEffect(() => {
    const alVolver = () => {
      if (Date.now() - ultima.current < 10_000) return;
      ultima.current = Date.now();
      actualizar().catch(() => undefined);
    };
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const f = () => { if (document.visibilityState === 'visible') alVolver(); };
      document.addEventListener('visibilitychange', f);
      return () => document.removeEventListener('visibilitychange', f);
    }
    const sub = AppState.addEventListener('change', (e) => { if (e === 'active') alVolver(); });
    return () => sub.remove();
  }, [actualizar]);

  const pedir = useCallback(async (email: string) => {
    if (!CONFIG) throw new Error('La app no está conectada al servidor.');
    await pedirCodigo(CONFIG, email);
  }, []);

  const entrar = useCallback(async (email: string, codigo: string) => {
    if (!CONFIG) throw new Error('La app no está conectada al servidor.');
    const s = await verificarCodigo(CONFIG, email, codigo);
    setSesion(s);
    setEstado('dentro');
    await cargarPlan(s);
  }, [cargarPlan]);

  const salir = useCallback(async () => {
    if (CONFIG) await cerrarSesion(CONFIG, sesion);
    setSesion(null);
    setSuscripcion(null);
    setEstado(CONFIG ? 'fuera' : 'no-disponible');
  }, [sesion]);

  const valor = useMemo<EstadoCuenta>(() => ({
    estado, sesion, suscripcion, errorPlan, plan: planActivo(suscripcion, new Date()), pedir, entrar, salir, actualizar,
  }), [estado, sesion, suscripcion, errorPlan, pedir, entrar, salir, actualizar]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useCuenta(): EstadoCuenta {
  const c = useContext(Contexto);
  if (!c) throw new Error('useCuenta debe usarse dentro de CuentaProvider');
  return c;
}
