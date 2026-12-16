/** Últimos resultados de un equipo en cuadraditos: V (verde), E (gris), D (rojo). */
import { View } from 'react-native';

import type { PartidoForma } from '../datos/tipos';
import { fuentes } from '../tema';
import { T } from './Base';

const FONDOS: Record<string, string> = { V: '#166534', E: '#475569', D: '#991B1B' };
const NOMBRES: Record<string, string> = { V: 'victoria', E: 'empate', D: 'derrota' };

export function Forma({ forma, alinear = 'flex-start' }: { forma: PartidoForma[]; alinear?: 'flex-start' | 'flex-end' }) {
  // Se enseña de más antiguo a más reciente (el último, a la derecha)
  const lista = [...forma].reverse();
  return (
    <View style={{ flexDirection: 'row', gap: 4, justifyContent: alinear }}
      accessibilityLabel={`Últimos partidos: ${lista.map((f) => NOMBRES[f.resultado]).join(', ')}`}>
      {lista.map((f, i) => (
        <View key={`${f.fecha}${i}`} style={{ width: 22, height: 22, borderRadius: 6, backgroundColor: FONDOS[f.resultado] ?? FONDOS.E,
          alignItems: 'center', justifyContent: 'center' }}>
          <T v="pequeno" style={{ color: '#FFFFFF', fontFamily: fuentes.negrita, fontSize: 11, lineHeight: 14 }}>{f.resultado}</T>
        </View>
      ))}
    </View>
  );
}
