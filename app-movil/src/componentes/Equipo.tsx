/** Distintivo del equipo: abreviatura sobre su color (no usamos escudos oficiales). */
import { StyleSheet, Text, View } from 'react-native';

import { abreviatura, colorEquipo } from '../logica/formato';
import { colores, fuentes } from '../tema';

export function Distintivo({ nombre, tam = 36 }: { nombre: string; tam?: number }) {
  const c = colorEquipo(nombre);
  return (
    <View style={[e.circulo, { width: tam, height: tam, borderRadius: tam / 2, borderColor: c, backgroundColor: `${c}22` }]}>
      <Text style={[e.texto, { fontSize: tam * 0.3, color: colores.texto }]}>{abreviatura(nombre)}</Text>
    </View>
  );
}

const e = StyleSheet.create({
  circulo: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  texto: { fontFamily: fuentes.negrita, letterSpacing: 0.3 },
});
