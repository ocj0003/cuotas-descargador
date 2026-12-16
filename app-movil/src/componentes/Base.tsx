/** Piezas básicas: texto con la tipografía de la app, tarjeta, etiqueta, barra y botón. */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { colores, coloresCategoria, espacio, fuentes, radio } from '../tema';

type Variante = 'titulo' | 'subtitulo' | 'cuerpo' | 'pequeno' | 'etiqueta' | 'numero';

const estilosTexto: Record<Variante, TextStyle> = {
  titulo: { fontFamily: fuentes.negrita, fontSize: 28, lineHeight: 32, color: colores.texto, letterSpacing: -0.5 },
  subtitulo: { fontFamily: fuentes.media, fontSize: 17, lineHeight: 22, color: colores.texto },
  cuerpo: { fontFamily: fuentes.normal, fontSize: 15, lineHeight: 22, color: colores.texto2 },
  pequeno: { fontFamily: fuentes.normal, fontSize: 13, lineHeight: 18, color: colores.texto3 },
  etiqueta: { fontFamily: fuentes.media, fontSize: 12, lineHeight: 16, color: colores.texto3, letterSpacing: 0.4 },
  numero: { fontFamily: fuentes.negrita, fontSize: 22, lineHeight: 26, color: colores.texto, fontVariant: ['tabular-nums'] },
};

export function T({ v = 'cuerpo', style, children, lineas }: { v?: Variante; style?: StyleProp<TextStyle>; children: ReactNode; lineas?: number }) {
  return <Text style={[estilosTexto[v], style]} numberOfLines={lineas}>{children}</Text>;
}

export function Tarjeta({ children, style, alPulsar, etiquetaAccesible }: {
  children: ReactNode; style?: StyleProp<ViewStyle>; alPulsar?: () => void; etiquetaAccesible?: string;
}) {
  if (!alPulsar) return <View style={[e.tarjeta, style]}>{children}</View>;
  return (
    <Pressable onPress={alPulsar} accessibilityRole="button" accessibilityLabel={etiquetaAccesible}
      style={({ pressed }) => [e.tarjeta, pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] }, style]}>
      {children}
    </Pressable>
  );
}

export function Chip({ texto, fondo, color }: { texto: string; fondo: string; color: string }) {
  return (
    <View style={[e.chip, { backgroundColor: fondo }]}>
      <Text style={[e.chipTexto, { color }]}>{texto}</Text>
    </View>
  );
}

export function ChipCategoria({ categoria }: { categoria: string }) {
  const c = coloresCategoria[categoria] ?? coloresCategoria.resultado;
  const texto = categoria === 'tarjetas amarillas' ? 'TARJETAS' : (categoria || 'pick').toUpperCase();
  return <Chip texto={texto} fondo={c.fondo} color={c.texto} />;
}

export function Barra({ porcentaje, color = colores.verde, alto = 6 }: { porcentaje: number; color?: string; alto?: number }) {
  return (
    <View style={[e.barra, { height: alto, borderRadius: alto / 2 }]}>
      <View style={{ width: `${Math.max(0, Math.min(100, porcentaje))}%`, height: alto, borderRadius: alto / 2, backgroundColor: color }} />
    </View>
  );
}

export function Boton({ texto, alPulsar, secundario }: { texto: string; alPulsar: () => void; secundario?: boolean }) {
  return (
    <Pressable onPress={alPulsar} accessibilityRole="button"
      style={({ pressed }) => [e.boton, secundario && e.botonSec, pressed && { opacity: 0.85 }]}>
      <Text style={[e.botonTexto, secundario && { color: colores.texto }]}>{texto}</Text>
    </Pressable>
  );
}

export function Seccion({ titulo, accion, children }: { titulo: string; accion?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ marginTop: espacio.xl }}>
      <View style={e.seccionCab}>
        <T v="subtitulo">{titulo}</T>
        {accion}
      </View>
      {children}
    </View>
  );
}

export const e = StyleSheet.create({
  tarjeta: { backgroundColor: colores.superficie, borderRadius: radio.l, borderWidth: 1, borderColor: colores.borde, padding: espacio.l },
  chip: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: radio.s },
  chipTexto: { fontFamily: fuentes.media, fontSize: 11, letterSpacing: 0.6 },
  barra: { width: '100%', backgroundColor: colores.borde, overflow: 'hidden' },
  boton: { backgroundColor: colores.verde, borderRadius: radio.pill, paddingVertical: 13, paddingHorizontal: 20, alignItems: 'center', minHeight: 46, justifyContent: 'center' },
  botonSec: { backgroundColor: colores.superficie2, borderWidth: 1, borderColor: colores.borde },
  botonTexto: { fontFamily: fuentes.media, fontSize: 15, color: '#04140D' },
  seccionCab: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: espacio.m },
  pastilla: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: radio.pill, backgroundColor: colores.superficie, borderWidth: 1, borderColor: colores.borde, minHeight: 38, justifyContent: 'center' },
  pastillaTexto: { fontFamily: fuentes.media, fontSize: 14, color: colores.texto2 },
});

/** Selector de opciones en forma de pastillas (Todos / Ganados / …) */
export function Segmentado<K extends string>({ opciones, valor, alCambiar }: {
  opciones: { clave: K; texto: string }[]; valor: K; alCambiar: (k: K) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s }}>
      {opciones.map((o) => {
        const activo = o.clave === valor;
        return (
          <Pressable key={o.clave} onPress={() => alCambiar(o.clave)} accessibilityRole="button" accessibilityState={{ selected: activo }}
            style={[e.pastilla, activo && { backgroundColor: colores.azul, borderColor: colores.azul }]}>
            <Text style={[e.pastillaTexto, activo && { color: '#FFFFFF' }]}>{o.texto}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
