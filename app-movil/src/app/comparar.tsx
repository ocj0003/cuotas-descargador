/** Comparador de equipos: dos fichas de la temporada, una al lado de la otra. */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Seccion, T, Tarjeta } from '../componentes/Base';
import { BotonVolver } from '../componentes/BotonVolver';
import { Distintivo } from '../componentes/Equipo';
import { AvisoResponsable, Cargando, Vacio } from '../componentes/Estados';
import { Forma } from '../componentes/Forma';
import { Pantalla } from '../componentes/Pantalla';
import { useDatos } from '../datos/DatosContext';
import type { FichaEquipo } from '../datos/tipos';
import { fichaEquipo, filasComparacion } from '../logica/analisis';
import { colores, espacio, fuentes, radio } from '../tema';

type Lado = 'a' | 'b';

function Cabecera({ ficha, alPulsar, activo }: { ficha: FichaEquipo; alPulsar: () => void; activo: boolean }) {
  return (
    <Pressable onPress={alPulsar} accessibilityRole="button" accessibilityLabel={`Cambiar ${ficha.nombre}`}
      style={({ pressed }) => [{ flex: 1, alignItems: 'center', padding: espacio.m, borderRadius: radio.l, borderWidth: 1,
        borderColor: activo ? colores.azul : colores.borde, backgroundColor: colores.superficie }, pressed && { opacity: 0.85 }]}>
      <Distintivo nombre={ficha.nombre} tam={48} />
      <T v="subtitulo" style={{ marginTop: espacio.s, textAlign: 'center', fontSize: 15 }} lineas={2}>{ficha.nombre}</T>
      <T v="pequeno">{ficha.posicion}º · {ficha.pts} pts</T>
      <T v="pequeno" style={{ color: colores.azul, marginTop: espacio.xs }}>{activo ? 'Elige abajo' : 'Cambiar'}</T>
    </Pressable>
  );
}

export default function Comparar() {
  const params = useLocalSearchParams<{ a?: string; b?: string }>();
  const { datos } = useDatos();
  const equipos = datos?.analisis?.equipos ?? [];
  const [elegidos, setElegidos] = useState<{ a?: string; b?: string }>({ a: params.a, b: params.b });
  const [eligiendo, setEligiendo] = useState<Lado | null>(null);
  if (!datos) return <Cargando />;
  if (!equipos.length) {
    return <Pantalla><BotonVolver /><Vacio titulo="Sin datos de equipos" texto="Todavía no hay estadísticas de los equipos. Vuelve a intentarlo más tarde." /></Pantalla>;
  }

  const a = fichaEquipo(datos.analisis, elegidos.a) ?? equipos[0];
  const b = fichaEquipo(datos.analisis, elegidos.b) ?? equipos.find((e) => e.nombre !== a.nombre) ?? equipos[1];
  const filas = filasComparacion(a, b);
  const elegir = (nombre: string) => {
    if (!eligiendo) return;
    setElegidos({ a: a.nombre, b: b.nombre, [eligiendo]: nombre });
    setEligiendo(null);
  };

  return (
    <Pantalla>
      <BotonVolver />
      <T v="titulo">Comparar equipos</T>
      <T v="pequeno" style={{ marginTop: espacio.xs, marginBottom: espacio.l }}>
        LaLiga {datos.analisis?.temporada} · toca un equipo para cambiarlo
      </T>

      <View style={{ flexDirection: 'row', gap: espacio.s, alignItems: 'stretch' }}>
        <Cabecera ficha={a} activo={eligiendo === 'a'} alPulsar={() => setEligiendo(eligiendo === 'a' ? null : 'a')} />
        <View style={{ justifyContent: 'center' }}><T v="etiqueta">VS</T></View>
        <Cabecera ficha={b} activo={eligiendo === 'b'} alPulsar={() => setEligiendo(eligiendo === 'b' ? null : 'b')} />
      </View>

      {eligiendo && (
        <Tarjeta style={{ marginTop: espacio.m }}>
          <T v="pequeno" style={{ marginBottom: espacio.s }}>Elige el equipo {eligiendo === 'a' ? 'de la izquierda' : 'de la derecha'}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s }}>
            {equipos.map((e) => {
              const otro = eligiendo === 'a' ? b.nombre : a.nombre;
              const deshabilitado = e.nombre === otro;
              return (
                <Pressable key={e.nombre} disabled={deshabilitado} onPress={() => elegir(e.nombre)} accessibilityRole="button"
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, minHeight: 40,
                    borderRadius: radio.pill, borderWidth: 1, borderColor: colores.borde, backgroundColor: colores.superficie2,
                    opacity: deshabilitado ? 0.35 : 1 }}>
                  <Distintivo nombre={e.nombre} tam={24} />
                  <T v="pequeno" style={{ color: colores.texto }}>{e.nombre}</T>
                </Pressable>
              );
            })}
          </View>
        </Tarjeta>
      )}

      <Seccion titulo="Últimos 5 partidos">
        <Tarjeta style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Forma forma={a.forma} />
          <Forma forma={b.forma} alinear="flex-end" />
        </Tarjeta>
        <T v="pequeno" style={{ marginTop: espacio.s }}>El más reciente es el de la derecha de cada equipo.</T>
      </Seccion>

      <Seccion titulo="Temporada">
        <Tarjeta style={{ paddingVertical: espacio.s }}>
          <Fila etiqueta="Partidos (V-E-D)" a={`${a.pj} (${a.g}-${a.e}-${a.p})`} b={`${b.pj} (${b.g}-${b.e}-${b.p})`} mejor={null} cuotaA={null} primera />
          <Fila etiqueta="Goles (a favor - en contra)" a={`${a.gf}-${a.gc}`} b={`${b.gf}-${b.gc}`} mejor={null} cuotaA={null} />
          {filas.map((f) => <Fila key={f.etiqueta} {...f} />)}
        </Tarjeta>
        <T v="pequeno" style={{ marginTop: espacio.s }}>
          En verde, el que sale mejor en cada dato. Clasificación por puntos, diferencia de goles y goles a favor (aproximada: LaLiga desempata antes por los partidos entre ellos).
          Ataque y defensa salen de nuestro modelo: 100 es un equipo medio y más es mejor.
          Datos hasta el {datos.analisis?.datos_hasta.split('-').reverse().join('/')}.
        </T>
      </Seccion>
      <AvisoResponsable />
    </Pantalla>
  );
}

function Fila({ etiqueta, a, b, mejor, cuotaA, primera }: {
  etiqueta: string; a: string; b: string; mejor: Lado | null; cuotaA: number | null; primera?: boolean;
}) {
  const color = (l: Lado) => (mejor === l ? colores.verde : colores.texto);
  return (
    <View style={{ paddingVertical: espacio.m, borderTopWidth: primera ? 0 : 1, borderTopColor: colores.borde }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <T style={{ width: 84, fontFamily: fuentes.negrita, color: color('a') }}>{a}</T>
        <T v="pequeno" style={{ flex: 1, textAlign: 'center' }}>{etiqueta}</T>
        <T style={{ width: 84, textAlign: 'right', fontFamily: fuentes.negrita, color: color('b') }}>{b}</T>
      </View>
      {cuotaA !== null && (
        <View style={{ flexDirection: 'row', height: 5, marginTop: espacio.s, gap: 3 }}>
          <View style={{ flex: Math.max(cuotaA, 0.02), borderRadius: 3, backgroundColor: mejor === 'a' ? colores.verde : colores.borde }} />
          <View style={{ flex: Math.max(1 - cuotaA, 0.02), borderRadius: 3, backgroundColor: mejor === 'b' ? colores.verde : colores.borde }} />
        </View>
      )}
    </View>
  );
}
