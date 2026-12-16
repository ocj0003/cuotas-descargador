/** Contenedor de cada pantalla: fondo, márgenes, zona segura, deslizar para actualizar y ancho máximo en web. */
import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useDatos } from '../datos/DatosContext';
import { colores, espacio } from '../tema';
import { T } from './Base';

export function Pantalla({ children, conRecarga = true }: { children: ReactNode; conRecarga?: boolean }) {
  const { top } = useSafeAreaInsets();
  const { cargando, recargar } = useDatos();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colores.fondo }}
      contentContainerStyle={{ paddingTop: top + espacio.l, paddingHorizontal: espacio.l, paddingBottom: espacio.xxl, width: '100%', maxWidth: 560, alignSelf: 'center' }}
      refreshControl={conRecarga ? <RefreshControl refreshing={cargando} onRefresh={recargar} tintColor={colores.verde} /> : undefined}>
      {children}
    </ScrollView>
  );
}

/** Aviso cuando los datos no son los últimos (copia de demostración o sin conexión). */
export function AvisoDatos() {
  const { datos, desdeCache, error } = useDatos();
  if (!datos) return null;
  if (!datos.demo && !desdeCache) return null;
  const texto = datos.demo
    ? 'Modo demostración: copia guardada de los datos reales del 16/12/2026.'
    : `Sin conexión: enseñando la última copia guardada. ${error ?? ''}`;
  return (
    <View style={{ backgroundColor: colores.ambarSuave, borderRadius: 12, padding: espacio.m, marginBottom: espacio.l }}>
      <T v="pequeno" style={{ color: colores.ambar }}>{texto}</T>
    </View>
  );
}
