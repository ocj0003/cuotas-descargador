/** Lista de partidos de tenis con la mejor cuota de cada jugador (sin empate). */
import { View } from 'react-native';

import type { PartidoTenis } from '../datos/tipos';
import { cuota, hora, numero } from '../logica/formato';
import { probabilidadesTenis, proximosTenis, tenisPorDia } from '../logica/tenis';
import { colores, espacio, fuentes } from '../tema';
import { T } from './Base';
import { Vacio } from './Estados';

function Caja({ valor, casa }: { valor: number; casa: string }) {
  return (
    <View style={{ width: 64, height: 52, borderRadius: 10, backgroundColor: colores.superficie2, borderWidth: 1, borderColor: colores.borde,
      alignItems: 'center', justifyContent: 'center' }}>
      <T style={{ fontFamily: fuentes.negrita, fontSize: 15, color: colores.texto }}>{cuota(valor)}</T>
      <T style={{ fontSize: 10, lineHeight: 13, color: colores.texto2 }} lineas={1}>{casa}</T>
    </View>
  );
}

function FilaTenis({ p }: { p: PartidoTenis }) {
  const prob = probabilidadesTenis(p);
  return (
    <View accessible accessibilityLabel={`${p.jugador_1} contra ${p.jugador_2}, ${p.circuito} ${p.torneo}, ${hora(p.fecha)}. Cuotas ${cuota(p.mejor_1.cuota)} y ${cuota(p.mejor_2.cuota)}`}
      style={{ paddingVertical: 12, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: colores.borde }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="pequeno" style={{ fontSize: 11, color: colores.texto2 }} lineas={1}>{hora(p.fecha)} · {p.circuito} {p.torneo}</T>
          <T style={{ marginTop: 4, fontFamily: fuentes.media, fontSize: 15, color: colores.texto }} lineas={1}>{p.jugador_1}</T>
          <T style={{ marginTop: 2, fontFamily: fuentes.media, fontSize: 15, color: colores.texto }} lineas={1}>{p.jugador_2}</T>
        </View>
        <Caja valor={p.mejor_1.cuota} casa={p.mejor_1.casa} />
        <Caja valor={p.mejor_2.cuota} casa={p.mejor_2.casa} />
      </View>
      {prob && (
        <T v="pequeno" style={{ marginTop: 6, fontSize: 11 }}>
          Según las casas: {numero(prob.j1, 0)} % · {numero(prob.j2, 0)} %
        </T>
      )}
    </View>
  );
}

/** Partidos de tenis por día. `limite`: como mucho tantos partidos (Inicio enseña menos). */
export function ListaTenis({ lista, ahora, limite }: { lista: PartidoTenis[] | undefined; ahora: Date; limite?: number }) {
  const proximos = proximosTenis(lista, ahora).slice(0, limite ?? Infinity);
  if (!proximos.length) {
    return (
      <View style={{ marginTop: espacio.l, borderRadius: 18, backgroundColor: colores.superficie, borderWidth: 1, borderColor: colores.borde }}>
        <Vacio titulo="Ahora no hay tenis"
          texto="Enseñamos los torneos ATP y WTA más grandes de cada semana. Cuando empiece el siguiente, sus partidos saldrán aquí." />
      </View>
    );
  }
  return (
    <>
      {tenisPorDia(proximos).map((d) => (
        <View key={d.clave}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: espacio.xl, marginBottom: espacio.s }}>
            <T v="subtitulo" style={{ flex: 1, fontFamily: fuentes.negrita }}>{d.largo}</T>
            {['1', '2'].map((r) => <T key={r} v="pequeno" style={{ width: 64, marginLeft: espacio.s, textAlign: 'center', fontFamily: fuentes.media }}>{r}</T>)}
          </View>
          <View style={{ borderRadius: 16, backgroundColor: colores.superficie, borderWidth: 1, borderColor: colores.borde, overflow: 'hidden', marginTop: -1 }}>
            {d.partidos.map((p) => <FilaTenis key={p.id} p={p} />)}
          </View>
        </View>
      ))}
      <T v="pequeno" style={{ marginTop: espacio.s }}>
        Mejor cuota del ganador entre bet365, Winamax y Betway. En tenis todavía no tenemos modelo propio ni picks: solo comparamos cuotas.
      </T>
    </>
  );
}
