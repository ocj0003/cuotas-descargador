/** Pantallas de carga, error, vacío y aviso de juego responsable. */
import { ActivityIndicator, View } from 'react-native';

import { colores, espacio } from '../tema';
import { Boton, T } from './Base';
import { Icono } from './Icono';

export function Cargando() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: espacio.xxl }}>
      <ActivityIndicator color={colores.verde} />
      <T v="pequeno" style={{ marginTop: espacio.m }}>Cargando picks y cuotas…</T>
    </View>
  );
}

export function ErrorVista({ mensaje, reintentar }: { mensaje: string; reintentar: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: espacio.xxl }}>
      <Icono nombre="info" color={colores.rojo} tam={36} />
      <T v="subtitulo" style={{ marginTop: espacio.m, textAlign: 'center' }}>No se han podido cargar los datos</T>
      <T style={{ marginTop: espacio.s, textAlign: 'center' }}>{mensaje}</T>
      <View style={{ marginTop: espacio.xl, alignSelf: 'stretch' }}><Boton texto="Reintentar" alPulsar={reintentar} /></View>
    </View>
  );
}

export function Vacio({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: espacio.xxl, paddingHorizontal: espacio.l }}>
      <T v="subtitulo" style={{ textAlign: 'center' }}>{titulo}</T>
      <T style={{ marginTop: espacio.s, textAlign: 'center' }}>{texto}</T>
    </View>
  );
}

export function AvisoResponsable() {
  return (
    <View style={{ marginTop: espacio.xxl, paddingTop: espacio.l, borderTopWidth: 1, borderTopColor: colores.borde }}>
      <T v="pequeno" style={{ textAlign: 'center' }}>+18 · Juega con responsabilidad · jugarbien.es</T>
      <T v="pequeno" style={{ textAlign: 'center', marginTop: 2 }}>Picks informativos basados en estadísticas. No son apuestas seguras.</T>
    </View>
  );
}
