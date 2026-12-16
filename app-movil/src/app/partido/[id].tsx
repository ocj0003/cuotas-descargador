/** Detalle de un partido: probabilidades según las cuotas, mejores cuotas y el pick si lo hay. */
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Barra, Seccion, T, Tarjeta } from '../../componentes/Base';
import { Distintivo } from '../../componentes/Equipo';
import { AvisoResponsable, Cargando, Vacio } from '../../componentes/Estados';
import { BotonVolver } from '../../componentes/BotonVolver';
import { Pantalla } from '../../componentes/Pantalla';
import { TarjetaPick } from '../../componentes/Tarjetas';
import { useDatos } from '../../datos/DatosContext';
import { cuota, fechaPartido, numero, porcentaje } from '../../logica/formato';
import { idPartido, pickDePartido, probabilidadesMercado } from '../../logica/picks';
import { colores, espacio, radio } from '../../tema';

export default function DetallePartido() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { datos } = useDatos();
  if (!datos) return <Cargando />;
  const partido = datos.partidos.find((p) => idPartido(p) === decodeURIComponent(String(id)));
  if (!partido) return <Pantalla><BotonVolver /><Vacio titulo="Partido no encontrado" texto="Puede que ya se haya jugado." /></Pantalla>;

  const prob = probabilidadesMercado(partido);
  const pick = pickDePartido(partido, datos.picks);
  const filas: [string, string, number, string, number | undefined][] = [
    ['1', partido.local, partido.mejor_local.cuota, partido.mejor_local.casa, prob?.local],
    ['X', 'Empate', partido.mejor_empate.cuota, partido.mejor_empate.casa, prob?.empate],
    ['2', partido.visitante, partido.mejor_visitante.cuota, partido.mejor_visitante.casa, prob?.visitante],
  ];

  return (
    <Pantalla>
      <BotonVolver />
      <Tarjeta style={{ alignItems: 'center', paddingVertical: espacio.xl }}>
        <T v="etiqueta">{partido.liga.toUpperCase()} · {fechaPartido(partido.fecha)}</T>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: espacio.l, width: '100%' }}>
          {[partido.local, partido.visitante].map((n) => (
            <View key={n} style={{ flex: 1, alignItems: 'center' }}>
              <Distintivo nombre={n} tam={56} />
              <T v="subtitulo" style={{ marginTop: espacio.s, textAlign: 'center' }}>{n}</T>
            </View>
          ))}
        </View>
      </Tarjeta>

      <Seccion titulo="Probabilidad según las cuotas">
        <View style={{ flexDirection: 'row', gap: espacio.s }}>
          {filas.map(([r, nombre, , , p]) => (
            <Tarjeta key={r} style={{ flex: 1, padding: espacio.m, alignItems: 'center' }}>
              <T v="pequeno">{r}</T>
              <T v="numero" style={{ color: colores.verde, marginVertical: 2 }}>{p === undefined ? '–' : porcentaje(p)}</T>
              <T v="pequeno" lineas={1}>{nombre}</T>
              <View style={{ marginTop: espacio.s, width: '100%' }}><Barra porcentaje={p ?? 0} alto={5} /></View>
            </Tarjeta>
          ))}
        </View>
        {prob && (
          <T v="pequeno" style={{ marginTop: espacio.s }}>
            Calculado con las mejores cuotas, quitando el margen de las casas ({numero(prob.margen)} %).
          </T>
        )}
      </Seccion>

      <Seccion titulo="Mejores cuotas">
        <Tarjeta style={{ paddingVertical: espacio.s }}>
          {filas.map(([r, nombre, c, casa], i) => (
            <View key={r} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: espacio.m,
              borderTopWidth: i ? 1 : 0, borderTopColor: colores.borde }}>
              <View style={{ width: 30, height: 30, borderRadius: radio.s, backgroundColor: colores.superficie2, alignItems: 'center', justifyContent: 'center' }}>
                <T v="pequeno" style={{ color: colores.texto }}>{r}</T>
              </View>
              <T style={{ flex: 1, marginLeft: espacio.m, color: colores.texto }} lineas={1}>{nombre}</T>
              <T v="pequeno" style={{ marginRight: espacio.m }}>{casa}</T>
              <T v="numero" style={{ fontSize: 20 }}>{c ? cuota(c) : '–'}</T>
            </View>
          ))}
        </Tarjeta>
        <T v="pequeno" style={{ marginTop: espacio.s }}>Comparando {partido.numero_casas} {partido.numero_casas === 1 ? 'casa' : 'casas'}.</T>
      </Seccion>

      <Seccion titulo="Nuestro pick">
        {pick ? <TarjetaPick pick={pick} conEstado={pick.estado !== 'pendiente'} />
          : <Tarjeta><T>Ninguna apuesta de este partido tiene valor suficiente. Es mejor no apostar que forzar un pick.</T></Tarjeta>}
      </Seccion>
      <AvisoResponsable />
    </Pantalla>
  );
}
