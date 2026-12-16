import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { colores, espacio } from '../tema';
import { T } from './Base';
import { Icono } from './Icono';

export function BotonVolver() {
  return (
    <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel="Volver"
      hitSlop={12} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: espacio.l, minHeight: 44 }}>
      <Icono nombre="volver" color={colores.texto} tam={24} />
      <T style={{ color: colores.texto }}>Volver</T>
    </Pressable>
  );
}
