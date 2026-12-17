import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { colores, espacio, fuentes, radio } from '../tema';
import { T } from './Base';
import { Icono } from './Icono';

/** Botón "Volver" en un recuadro azul (azul marino de las tarjetas y la barra de abajo, con borde). */
export function BotonVolver() {
  return (
    <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel="Volver"
      hitSlop={8}
      style={({ pressed }) => [{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', marginBottom: espacio.l, minHeight: 40,
        paddingLeft: espacio.s, paddingRight: espacio.l, borderRadius: radio.pill, backgroundColor: colores.superficie, borderWidth: 1, borderColor: colores.borde }, pressed && { opacity: 0.8 }]}>
      <Icono nombre="volver" color="#FFFFFF" tam={22} />
      <T style={{ color: '#FFFFFF', fontFamily: fuentes.media }}>Volver</T>
    </Pressable>
  );
}
