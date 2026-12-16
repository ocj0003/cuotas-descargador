/** Detalle de un partido: probabilidades (modelo y casas), mejores cuotas y el pick si lo hay. */
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Barra, Boton, Seccion, T, Tarjeta } from '../../componentes/Base';
import { BotonVolver } from '../../componentes/BotonVolver';
import { Distintivo } from '../../componentes/Equipo';
import { AvisoResponsable, Cargando, Vacio } from '../../componentes/Estados';
import { Pantalla } from '../../componentes/Pantalla';
import { TarjetaPick } from '../../componentes/Tarjetas';
import { useDatos } from '../../datos/DatosContext';
import { fichaEquipo, prediccionDePartido } from '../../logica/analisis';
import { cuota, fechaPartido, numero, porcentaje } from '../../logica/formato';
import { idPartido, pickDePartido, probabilidadesMercado } from '../../logica/picks';
import { colores, espacio, fuentes, radio } from '../../tema';

export default function DetallePartido() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { datos } = useDatos();
  if (!datos) return <Cargando />;
  const partido = datos.partidos.find((p) => idPartido(p) === decodeURIComponent(String(id)));
  if (!partido) return <Pantalla><BotonVolver /><Vacio titulo="Partido no encontrado" texto="Puede que ya se haya jugado." /></Pantalla>;

  const mercado = probabilidadesMercado(partido);
  const modelo = prediccionDePartido(datos.analisis, partido);
  const pick = pickDePartido(partido, datos.picks);
  const hayFichas = !!fichaEquipo(datos.analisis, partido.local) && !!fichaEquipo(datos.analisis, partido.visitante);
  const filas: { r: string; nombre: string; c: number; casa: string; casas?: number; nuestro?: number }[] = [
    { r: '1', nombre: partido.local, c: partido.mejor_local.cuota, casa: partido.mejor_local.casa, casas: mercado?.local, nuestro: modelo?.prob_local },
    { r: 'X', nombre: 'Empate', c: partido.mejor_empate.cuota, casa: partido.mejor_empate.casa, casas: mercado?.empate, nuestro: modelo?.prob_empate },
    { r: '2', nombre: partido.visitante, c: partido.mejor_visitante.cuota, casa: partido.mejor_visitante.casa, casas: mercado?.visitante, nuestro: modelo?.prob_visitante },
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
        {modelo?.goles_local !== undefined && modelo.goles_visitante !== undefined && (
          <T v="pequeno" style={{ marginTop: espacio.m }}>
            Goles esperados: {numero(modelo.goles_local, 1)} – {numero(modelo.goles_visitante, 1)}
          </T>
        )}
      </Tarjeta>
      {hayFichas && (
        <View style={{ marginTop: espacio.m }}>
          <Boton secundario texto="Comparar los dos equipos"
            alPulsar={() => router.push({ pathname: '/comparar', params: { a: partido.local, b: partido.visitante } })} />
        </View>
      )}

      <Seccion titulo={modelo ? 'Probabilidades' : 'Probabilidad según las cuotas'}>
        <View style={{ flexDirection: 'row', gap: espacio.s }}>
          {filas.map((f) => {
            const principal = modelo ? f.nuestro : f.casas;
            return (
              <Tarjeta key={f.r} style={{ flex: 1, padding: espacio.m, alignItems: 'center' }}>
                <T v="pequeno">{f.r}</T>
                <T v="numero" style={{ color: colores.verde, marginVertical: 2 }}>{principal === undefined ? '–' : porcentaje(principal)}</T>
                <T v="pequeno" lineas={1}>{f.nombre}</T>
                <View style={{ marginTop: espacio.s, width: '100%' }}><Barra porcentaje={principal ?? 0} alto={5} /></View>
                {modelo && (
                  <T v="pequeno" style={{ marginTop: espacio.s, fontSize: 12 }}>Casas: {f.casas === undefined ? '–' : porcentaje(f.casas)}</T>
                )}
              </Tarjeta>
            );
          })}
        </View>
        {modelo ? (
          <>
            <Tarjeta style={{ marginTop: espacio.m }}>
              <View style={{ flexDirection: 'row' }}>
                {[['Más de 2,5 goles', modelo.mas_2_5], ['Marcan los dos', modelo.ambos_marcan]].map(([t, v]) => (
                  <View key={String(t)} style={{ flex: 1 }}>
                    <T v="pequeno">{t}</T>
                    <T v="numero" style={{ fontSize: 20, marginTop: 2 }}>{porcentaje(v as number | undefined)}</T>
                  </View>
                ))}
              </View>
              {!!modelo.marcadores?.length && (
                <>
                  <T v="pequeno" style={{ marginTop: espacio.l }}>Resultados más probables</T>
                  <View style={{ flexDirection: 'row', gap: espacio.s, marginTop: espacio.s }}>
                    {modelo.marcadores.map((m) => (
                      <View key={m.marcador} style={{ flex: 1, backgroundColor: colores.superficie2, borderRadius: radio.m, paddingVertical: espacio.s, alignItems: 'center' }}>
                        <T style={{ fontFamily: fuentes.negrita, color: colores.texto, fontSize: 17 }}>{m.marcador}</T>
                        <T v="pequeno">{porcentaje(m.prob)}</T>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </Tarjeta>
            {modelo.pocos_datos && (
              <T v="pequeno" style={{ marginTop: espacio.s, color: colores.ambar }}>
                Uno de los equipos tiene pocos partidos recientes en LaLiga: tómalo con más cautela.
              </T>
            )}
            <T v="pequeno" style={{ marginTop: espacio.s }}>
              El porcentaje grande es de nuestro modelo Dixon-Coles, calculado con los partidos de LaLiga de los últimos 18 meses.
              En nuestra prueba con 922 partidos acertó el 1X2 mejor que el modelo con el que elegimos los picks, pero peor que las casas de apuestas.
              «Casas» es lo que dicen las mejores cuotas, sin su margen{mercado ? ` (${numero(mercado.margen)} %)` : ''}.
              Por eso un pick puede no coincidir con estos porcentajes.
            </T>
          </>
        ) : mercado && (
          <T v="pequeno" style={{ marginTop: espacio.s }}>
            Calculado con las mejores cuotas, quitando el margen de las casas ({numero(mercado.margen)} %).
          </T>
        )}
      </Seccion>

      <Seccion titulo="Mejores cuotas">
        <Tarjeta style={{ paddingVertical: espacio.s }}>
          {filas.map((f, i) => (
            <View key={f.r} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: espacio.m,
              borderTopWidth: i ? 1 : 0, borderTopColor: colores.borde }}>
              <View style={{ width: 30, height: 30, borderRadius: radio.s, backgroundColor: colores.superficie2, alignItems: 'center', justifyContent: 'center' }}>
                <T v="pequeno" style={{ color: colores.texto }}>{f.r}</T>
              </View>
              <T style={{ flex: 1, marginLeft: espacio.m, color: colores.texto }} lineas={1}>{f.nombre}</T>
              <T v="pequeno" style={{ marginRight: espacio.m }}>{f.casa}</T>
              <T v="numero" style={{ fontSize: 20 }}>{f.c ? cuota(f.c) : '–'}</T>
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
