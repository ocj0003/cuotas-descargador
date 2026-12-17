import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icono, type NombreIcono } from '../../componentes/Icono';
import { colores, fuentes } from '../../tema';

const PESTANAS: { nombre: string; titulo: string; icono: NombreIcono }[] = [
  { nombre: 'index', titulo: 'Inicio', icono: 'inicio' },
  { nombre: 'partidos', titulo: 'Partidos', icono: 'partidos' },
  { nombre: 'alertas', titulo: 'Alertas', icono: 'campana' },
  { nombre: 'historial', titulo: 'Historial', icono: 'historial' },
  { nombre: 'ajustes', titulo: 'Perfil', icono: 'usuario' },
];

/** Barra de abajo grande: iconos de 30 y textos de 13, fáciles de pulsar con el dedo. */
export default function Pestanas() {
  // En el iPhone, la raya de abajo (zona segura) se suma a la altura para que no tape nada
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colores.azul,
        tabBarInactiveTintColor: colores.texto3,
        tabBarStyle: { backgroundColor: colores.superficie, borderTopColor: colores.borde, height: 86 + bottom, paddingTop: 6, paddingBottom: 8 + bottom },
        tabBarItemStyle: { paddingVertical: 4 },
        tabBarIconStyle: { width: 32, height: 32 },
        tabBarLabelStyle: { fontFamily: fuentes.media, fontSize: 13, lineHeight: 18, marginTop: 4 },
        sceneStyle: { backgroundColor: colores.fondo },
      }}>
      {PESTANAS.map((p) => (
        <Tabs.Screen key={p.nombre} name={p.nombre}
          options={{ title: p.titulo, tabBarIcon: ({ color }) => <Icono nombre={p.icono} color={String(color ?? colores.texto3)} tam={30} /> }} />
      ))}
    </Tabs>
  );
}
