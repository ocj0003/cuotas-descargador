import { Tabs } from 'expo-router';
import { Platform } from 'react-native';

import { Icono, type NombreIcono } from '../../componentes/Icono';
import { colores, fuentes } from '../../tema';

const PESTANAS: { nombre: string; titulo: string; icono: NombreIcono }[] = [
  { nombre: 'index', titulo: 'Inicio', icono: 'inicio' },
  { nombre: 'partidos', titulo: 'Partidos', icono: 'partidos' },
  { nombre: 'alertas', titulo: 'Alertas', icono: 'campana' },
  { nombre: 'historial', titulo: 'Historial', icono: 'historial' },
  { nombre: 'ajustes', titulo: 'Ajustes', icono: 'ajustes' },
];

export default function Pestanas() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colores.azul,
        tabBarInactiveTintColor: colores.texto3,
        tabBarStyle: { backgroundColor: colores.superficie, borderTopColor: colores.borde, ...(Platform.OS === 'web' ? { height: 64, paddingTop: 6, paddingBottom: 8 } : {}) },
        tabBarLabelStyle: { fontFamily: fuentes.media, fontSize: 11 },
        sceneStyle: { backgroundColor: colores.fondo },
      }}>
      {PESTANAS.map((p) => (
        <Tabs.Screen key={p.nombre} name={p.nombre}
          options={{ title: p.titulo, tabBarIcon: ({ color }) => <Icono nombre={p.icono} color={String(color ?? colores.texto3)} tam={24} /> }} />
      ))}
    </Tabs>
  );
}
