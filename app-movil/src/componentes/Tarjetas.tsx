/** Tarjetas de pick y de partido, compartidas por varias pantallas. */
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { cuota, conSigno, fechaPartido, hora, porcentaje } from '../logica/formato';
import { idPartido } from '../logica/picks';
import type { Estado, MovimientoPartido, Partido, Pick } from '../datos/tipos';
import { colores, espacio, fuentes, radio } from '../tema';
import { Barra, ChipCategoria, Chip, T, Tarjeta } from './Base';
import { Variacion } from './Cambios';
import { Distintivo } from './Equipo';
import { Icono } from './Icono';
import { ligaDe, nombreCortoLiga } from '../logica/ligas';

export const ESTADOS: Record<Estado, { texto: string; fondo: string; color: string }> = {
  pendiente: { texto: 'Pendiente', fondo: colores.superficie2, color: colores.texto2 },
  acierto: { texto: 'Acierto', fondo: colores.verdeSuave, color: colores.verde },
  fallo: { texto: 'Fallo', fondo: colores.rojoSuave, color: colores.rojo },
  nulo: { texto: 'Nulo', fondo: colores.superficie2, color: colores.texto2 },
};

export function TarjetaPick({ pick, conEstado }: { pick: Pick; conEstado?: boolean }) {
  const est = ESTADOS[pick.estado];
  return (
    <Tarjeta alPulsar={() => router.push(`/pick/${pick.id}`)} etiquetaAccesible={`${pick.texto}, cuota ${cuota(pick.cuota)}`} style={{ marginBottom: espacio.m }}>
      <View style={e.fila}>
        <ChipCategoria categoria={pick.categoria} />
        <T v="pequeno" style={{ marginLeft: 'auto' }}>{nombreCortoLiga(ligaDe(pick))} · {fechaPartido(pick.fecha_partido)}</T>
      </View>
      <T v="pequeno" style={{ marginTop: espacio.m, color: colores.texto2 }} lineas={1}>{pick.local}  vs  {pick.visitante}</T>
      <View style={[e.fila, { marginTop: 2 }]}>
        <T v="subtitulo" style={{ flex: 1, fontFamily: fuentes.negrita, fontSize: 18 }}>{pick.texto}</T>
        <View style={{ alignItems: 'flex-end', marginLeft: espacio.m }}>
          <T v="numero" style={{ color: colores.verde, fontSize: 26 }}>{cuota(pick.cuota)}</T>
          <T v="pequeno">{pick.casa}</T>
        </View>
      </View>
      <View style={{ marginTop: espacio.m }}>
        <Barra porcentaje={pick.probabilidad} color={colores.azul} />
      </View>
      <View style={[e.fila, { marginTop: espacio.s }]}>
        <T v="pequeno" style={{ color: '#7FB0FF' }}>Prob. {porcentaje(pick.probabilidad)}</T>
        <T v="pequeno" style={{ color: colores.verde, marginLeft: espacio.m }}>Valor {conSigno(pick.valor, 1, ' %')}</T>
        {conEstado ? (
          <View style={{ marginLeft: 'auto' }}><Chip texto={est.texto} fondo={est.fondo} color={est.color} /></View>
        ) : (
          <View style={[e.fila, { marginLeft: 'auto' }]}>
            <T v="pequeno" style={{ color: colores.texto2 }}>Ver análisis</T>
            <Icono nombre="flecha" color={colores.texto2} tam={16} />
          </View>
        )}
      </View>
    </Tarjeta>
  );
}

/** Por debajo de este cambio (%) no se pone flecha en la tarjeta, para no llenarla de ruido. */
const CAMBIO_MINIMO_TARJETA = 3;

export function TarjetaPartido({ partido, tienePick, movimiento }: { partido: Partido; tienePick: boolean; movimiento?: MovimientoPartido }) {
  const cuotas: ['1' | 'X' | '2', number, string][] = [
    ['1', partido.mejor_local.cuota, partido.mejor_local.casa],
    ['X', partido.mejor_empate.cuota, partido.mejor_empate.casa],
    ['2', partido.mejor_visitante.cuota, partido.mejor_visitante.casa],
  ];
  return (
    <Tarjeta alPulsar={() => router.push(`/partido/${encodeURIComponent(idPartido(partido))}`)}
      etiquetaAccesible={`${partido.local} contra ${partido.visitante}`} style={{ marginBottom: espacio.m }}>
      <View style={e.fila}>
        <T v="etiqueta">{partido.liga.toUpperCase()}</T>
        {tienePick && <View style={{ marginLeft: espacio.s }}><Chip texto="PICK" fondo={colores.verdeSuave} color={colores.verde} /></View>}
        <View style={[e.fila, { marginLeft: 'auto' }]}>
          <Icono nombre="reloj" color={colores.texto3} tam={14} />
          <T v="pequeno" style={{ marginLeft: 4 }}>{hora(partido.fecha)}</T>
        </View>
      </View>
      <View style={{ marginTop: espacio.m, gap: espacio.s }}>
        {[partido.local, partido.visitante].map((n) => (
          <View key={n} style={e.fila}>
            <Distintivo nombre={n} tam={28} />
            <T v="subtitulo" style={{ marginLeft: espacio.s, fontSize: 16 }} lineas={1}>{n}</T>
          </View>
        ))}
      </View>
      <View style={[e.fila, { marginTop: espacio.m, gap: espacio.s }]}>
        {cuotas.map(([r, c, casa]) => (
          <View key={r} style={e.cuota}>
            <T v="pequeno">{r}</T>
            <T v="subtitulo" style={{ fontFamily: fuentes.negrita }}>{c ? cuota(c) : '–'}</T>
            <T v="pequeno" style={{ fontSize: 11 }} lineas={1}>{casa}</T>
            {movimiento && Math.abs(movimiento.cambio_pct[r]) >= CAMBIO_MINIMO_TARJETA && (
              <Variacion pct={movimiento.cambio_pct[r]} tam={11} />
            )}
          </View>
        ))}
      </View>
    </Tarjeta>
  );
}

const e = StyleSheet.create({
  fila: { flexDirection: 'row', alignItems: 'center' },
  cuota: { flex: 1, backgroundColor: colores.superficie2, borderRadius: radio.m, paddingVertical: espacio.s, alignItems: 'center' },
});
