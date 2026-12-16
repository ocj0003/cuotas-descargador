/** Piezas para enseñar cambios de cuota: la flecha con el % y una fila de la lista de Inicio. */
import { router } from 'expo-router';
import { View } from 'react-native';

import { cuota, numero } from '../logica/formato';
import { type Cambio, nombreResultado } from '../logica/movimientos';
import { idPartido } from '../logica/picks';
import { colores, espacio, fuentes } from '../tema';
import { T, Tarjeta } from './Base';

/** Baja la cuota = las casas lo ven más probable (azul). Sube = menos probable (ámbar). */
export const COLOR_BAJA = '#7FB0FF';
export const COLOR_SUBE = colores.ambar;

export function Variacion({ pct, tam = 13 }: { pct: number; tam?: number }) {
  if (!pct) return <T v="pequeno" style={{ fontSize: tam }}>=</T>;
  const baja = pct < 0;
  return (
    <View accessible accessibilityLabel={`${baja ? 'baja' : 'sube'} un ${numero(Math.abs(pct))} por ciento`}>
      <T v="pequeno" style={{ fontSize: tam, fontFamily: fuentes.media, color: baja ? COLOR_BAJA : COLOR_SUBE }}>
        {baja ? '↓' : '↑'} {numero(Math.abs(pct))} %
      </T>
    </View>
  );
}

export function FilaCambio({ cambio }: { cambio: Cambio }) {
  const m = cambio.movimiento;
  return (
    <Tarjeta alPulsar={() => router.push(`/partido/${encodeURIComponent(idPartido(m))}`)}
      etiquetaAccesible={`${nombreResultado(m, cambio.resultado)}: de ${cuota(cambio.de)} a ${cuota(cambio.a)}`}
      style={{ marginBottom: espacio.s, paddingVertical: espacio.m }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, marginRight: espacio.m }}>
          <T v="pequeno" lineas={1}>{m.local} vs {m.visitante}</T>
          <T style={{ color: colores.texto, fontFamily: fuentes.media, marginTop: 2 }} lineas={1}>{nombreResultado(m, cambio.resultado)}</T>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T style={{ color: colores.texto, fontFamily: fuentes.negrita }}>
            <T v="pequeno" style={{ textDecorationLine: 'line-through' }}>{cuota(cambio.de)}</T>  {cuota(cambio.a)}
          </T>
          <Variacion pct={cambio.pct} />
        </View>
      </View>
    </Tarjeta>
  );
}
