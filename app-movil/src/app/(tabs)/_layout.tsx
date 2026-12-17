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

/** Barra de abajo grande: iconos de 27 y textos de 12, fáciles de pulsar con el dedo. */
export default function Pestanas() {
  // En el iPhone, la raya de abajo (zona segura) se suma a la altura para que no tape nada
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colores.azul,
        tabBarInactiveTintColor: colores.texto3,
        tabBarStyle: { backgroundColor: colores.superficie, borderTopColor: colores.borde, height: 74 + bottom, paddingTop: 6, paddingBottom: 6 + bottom },
        tabBarItemStyle: { paddingVertical: 2 },
        tabBarIconStyle: { width: 28, height: 28 },
        tabBarLabelStyle: { fontFamily: fuentes.media, fontSize: 12, lineHeight: 16, marginTop: 3 },
        sceneStyle: { backgroundColor: colores.fondo },
      }}>
      {PESTANAS.map((p) => (
        <Tabs.Screen key={p.nombre} name={p.nombre}
          options={{ title: p.titulo, tabBarIcon: ({ color }) => <Icono nombre={p.icono} color={String(color ?? colores.texto3)} tam={27} /> }} />
      ))}
    </Tabs>
  );
}
