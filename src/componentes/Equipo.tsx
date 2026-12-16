/** Distintivo del equipo: círculo con sus 3 letras y, debajo, una línea con los dos colores del club (no usamos escudos oficiales). */
import { StyleSheet, Text, View } from 'react-native';

import { abreviatura, coloresEquipo } from '../logica/formato';
import { colores, fuentes } from '../tema';

export function Distintivo({ nombre, tam = 36 }: { nombre: string; tam?: number }) {
  const [a, b] = coloresEquipo(nombre);
  const ancho = Math.round(tam * 0.6);
  const grosor = Math.max(2, Math.round(tam / 18));
  return (
    <View style={{ alignItems: 'center' }} accessibilityLabel={nombre}>
      <View style={[e.circulo, { width: tam, height: tam, borderRadius: tam / 2, borderColor: a, backgroundColor: `${a}22` }]}>
        <Text style={[e.texto, { fontSize: tam * 0.3, color: colores.texto }]} allowFontScaling={false}>{abreviatura(nombre)}</Text>
      </View>
      <View style={{ flexDirection: 'row', width: ancho, marginTop: Math.max(3, Math.round(tam * 0.1)) }}>
        <View style={{ flex: 1, height: grosor, borderTopLeftRadius: grosor, borderBottomLeftRadius: grosor, backgroundColor: a }} />
        <View style={{ flex: 1, height: grosor, borderTopRightRadius: grosor, borderBottomRightRadius: grosor, backgroundColor: b }} />
      </View>
    </View>
  );
}

const e = StyleSheet.create({
  circulo: { alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  texto: { fontFamily: fuentes.negrita, letterSpacing: 0.3 },
});
