/** "Por qué este pick": probabilidad, explicación, datos del modelo y prueba de que se publicó antes del partido. */
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Barra, Chip, ChipCategoria, Seccion, T, Tarjeta } from '../../componentes/Base';
import { COLOR_BAJA, COLOR_SUBE, Variacion } from '../../componentes/Cambios';
import { BotonVolver } from '../../componentes/BotonVolver';
import { AvisoResponsable, Cargando, Vacio } from '../../componentes/Estados';
import { Icono } from '../../componentes/Icono';
import { Pantalla } from '../../componentes/Pantalla';
import { ESTADOS } from '../../componentes/Tarjetas';
import { useDatos } from '../../datos/DatosContext';
import type { PartidoDetalle } from '../../datos/tipos';
import { conSigno, cuota, fechaHoraCompleta, fechaPartido, numero, porcentaje } from '../../logica/formato';
import { cuotaActualPick } from '../../logica/movimientos';
import { colores, espacio, fuentes, radio } from '../../tema';

function Fila({ izq, der, color }: { izq: string; der: string; color?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6 }}>
      <T style={{ flex: 1 }}>{izq}</T>
      <T style={{ fontFamily: fuentes.media, color: color ?? colores.texto }}>{der}</T>
    </View>
  );
}

function Cuadro({ r }: { r: string }) {
  const fondo = r === 'V' ? '#166534' : r === 'D' ? '#991B1B' : '#475569';
  return (
    <View style={{ width: 24, height: 24, borderRadius: 6, backgroundColor: fondo, alignItems: 'center', justifyContent: 'center', marginLeft: 4 }}>
      <T v="pequeno" style={{ color: '#FFFFFF', fontFamily: fuentes.negrita, fontSize: 12 }}>{r}</T>
    </View>
  );
}

function Ultimos({ titulo, etiqueta, filas }: { titulo: string; etiqueta: string; filas: PartidoDetalle[] }) {
  if (!filas.length) return null;
  const media = filas.reduce((a, f) => a + f.dato, 0) / filas.length;
  return (
    <Seccion titulo={`${titulo} · últimos ${filas.length}`}>
      <Tarjeta>
        <T v="pequeno" style={{ marginBottom: espacio.s }}>Número de la derecha: {etiqueta}</T>
        {filas.map((f, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6 }}>
            <Cuadro r={f.resultado} />
            <T v="pequeno" style={{ width: 52, marginLeft: espacio.s }}>{f.fecha}</T>
            <T style={{ flex: 1, color: colores.texto }} lineas={1}>vs {f.rival}</T>
            <T v="pequeno" style={{ marginRight: espacio.m }}>{f.marcador}</T>
            <T style={{ width: 32, textAlign: 'right', fontFamily: fuentes.negrita, color: colores.texto }}>{numero(f.dato, Number.isInteger(f.dato) ? 0 : 1)}</T>
          </View>
        ))}
        <T style={{ textAlign: 'right', marginTop: espacio.s, color: '#7FB0FF', fontFamily: fuentes.media }}>Media: {numero(media)}</T>
      </Tarjeta>
    </Seccion>
  );
}

export default function DetallePick() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { datos } = useDatos();
  if (!datos) return <Cargando />;
  const pick = datos.picks.find((p) => String(p.id) === String(id));
  if (!pick) return <Pantalla><BotonVolver /><Vacio titulo="Pick no encontrado" texto="Vuelve atrás y actualiza los datos." /></Pantalla>;

  const d = pick.detalle;
  const probCasa = d?.prob_casa ?? 100 / pick.cuota;
  const est = ESTADOS[pick.estado];
  const ahora = cuotaActualPick(datos.analisis, pick);
  const antes = (new Date(pick.fecha_partido).getTime() - new Date(pick.creado_en).getTime()) / 3_600_000;
  const antelacion = antes >= 48 ? `${numero(antes / 24, 0)} días` : `${numero(antes, 0)} horas`;

  return (
    <Pantalla>
      <BotonVolver />
      <T v="titulo" style={{ marginBottom: espacio.l }}>Por qué este pick</T>

      <Tarjeta style={{ backgroundColor: colores.superficie2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <ChipCategoria categoria={pick.categoria} />
          <T v="pequeno" style={{ marginLeft: 'auto' }}>{fechaPartido(pick.fecha_partido)}</T>
        </View>
        <T v="pequeno" style={{ marginTop: espacio.m, color: colores.texto2 }}>{pick.local}  vs  {pick.visitante}</T>
        <T v="titulo" style={{ fontSize: 22, lineHeight: 27, marginTop: 2 }}>{pick.texto}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: espacio.m }}>
          <T v="numero" style={{ color: colores.verde }}>{cuota(pick.cuota)}</T>
          <T style={{ marginLeft: espacio.s }}>en {pick.casa}</T>
          <View style={{ marginLeft: 'auto' }}><Chip texto={est.texto} fondo={est.fondo} color={est.color} /></View>
        </View>
        {pick.estado !== 'pendiente' && pick.goles_local !== null && (
          <T style={{ marginTop: espacio.s }}>
            Resultado: {numero(pick.goles_local, 0)}-{numero(pick.goles_visitante, 0)} · {pick.beneficio !== null ? `${conSigno(pick.beneficio, 2)} u` : ''}
          </T>
        )}
      </Tarjeta>

      {ahora && (
        <Seccion titulo="Cuota ahora">
          <Tarjeta>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <T v="pequeno">Al publicar el pick</T>
                <T v="numero" style={{ fontSize: 20, marginTop: 2 }}>{cuota(pick.cuota)}</T>
                <T v="pequeno">{pick.casa}</T>
              </View>
              <View style={{ flex: 1, alignItems: 'flex-end' }}>
                <T v="pequeno">Ahora</T>
                <T v="numero" style={{ fontSize: 20, marginTop: 2, color: ahora.pct < 0 ? COLOR_BAJA : ahora.pct > 0 ? COLOR_SUBE : colores.texto }}>{cuota(ahora.cuota)}</T>
                <View style={{ flexDirection: 'row', gap: espacio.s }}><T v="pequeno">{ahora.casa}</T><Variacion pct={ahora.pct} /></View>
              </View>
            </View>
            <T v="pequeno" style={{ marginTop: espacio.m }}>
              {ahora.pct < 0
                ? 'Ha bajado: las casas ven ahora este pick más probable que cuando lo publicamos.'
                : ahora.pct > 0
                  ? 'Ha subido: las casas lo ven ahora algo menos probable que cuando lo publicamos.'
                  : 'La cuota sigue igual que cuando lo publicamos.'}
              {' '}El valor y el resultado del pick se calculan siempre con la cuota de publicación.
            </T>
          </Tarjeta>
        </Seccion>
      )}

      <Seccion titulo="Probabilidad">
        <Tarjeta>
          <Fila izq="Según el modelo" der={porcentaje(pick.probabilidad)} color="#7FB0FF" />
          <Barra porcentaje={pick.probabilidad} color={colores.azul} alto={8} />
          <View style={{ height: espacio.m }} />
          <Fila izq="Según la cuota de la casa" der={porcentaje(probCasa)} color={colores.texto2} />
          <Barra porcentaje={probCasa} color={colores.texto3} alto={8} />
          <T v="numero" style={{ color: colores.verde, marginTop: espacio.l, fontSize: 20 }}>Valor {conSigno(pick.valor, 1, ' %')}</T>
          <T v="pequeno" style={{ marginTop: 2 }}>El modelo ve más probabilidad de la que paga la casa. No significa que sea seguro.</T>
        </Tarjeta>
      </Seccion>

      {d ? (
        <>
          <Seccion titulo="Explicación">
            <Tarjeta><T style={{ lineHeight: 23 }}>{d.explicacion}</T></Tarjeta>
          </Seccion>
          <Seccion titulo={`${d.estadistica.charAt(0).toUpperCase()}${d.estadistica.slice(1)} esperados`}>
            <Tarjeta>
              <Fila izq={pick.local} der={numero(d.esperado_local)} />
              <Fila izq={pick.visitante} der={numero(d.esperado_visitante)} />
            </Tarjeta>
          </Seccion>
          {d.cuotas.length > 0 && (
            <Seccion titulo="Esta apuesta en cada casa">
              <Tarjeta>
                {d.cuotas.map((c, i) => <Fila key={c.casa} izq={`${c.casa}${i ? '' : '  · mejor'}`} der={cuota(c.cuota)} color={i ? colores.texto2 : colores.verde} />)}
              </Tarjeta>
            </Seccion>
          )}
          <Seccion titulo="Forma · últimos 5 partidos">
            <Tarjeta>
              {[[pick.local, d.forma_local], [pick.visitante, d.forma_visitante]].map(([n, f]) => (
                <View key={n} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 6 }}>
                  <T style={{ flex: 1, color: colores.texto }}>{n}</T>
                  {[...f].map((r, i) => <Cuadro key={i} r={r} />)}
                </View>
              ))}
              <T v="pequeno" style={{ marginTop: espacio.xs }}>El más reciente está a la derecha.</T>
            </Tarjeta>
          </Seccion>
          <Ultimos titulo={d.titulo_local} etiqueta={d.etiqueta_local} filas={d.ultimos_local} />
          <Ultimos titulo={d.titulo_visitante} etiqueta={d.etiqueta_visitante} filas={d.ultimos_visitante} />
        </>
      ) : (
        <Seccion titulo="Explicación"><Tarjeta><T>Este pick no tiene datos de detalle.</T></Tarjeta></Seccion>
      )}

      <Seccion titulo="Registro inalterable">
        <Tarjeta>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Icono nombre="candado" color={colores.verde} />
            <T style={{ marginLeft: espacio.s, color: colores.texto, flex: 1 }}>Publicado {antelacion} antes del partido</T>
          </View>
          <T v="pequeno" style={{ marginTop: espacio.s }}>Guardado el {fechaHoraCompleta(pick.creado_en)} (hora de España). Desde entonces no se puede cambiar ni borrar.</T>
          <View style={{ marginTop: espacio.m, backgroundColor: colores.fondo, borderRadius: radio.s, padding: espacio.s }}>
            <T v="pequeno" style={{ fontFamily: 'monospace' }} lineas={1}>Huella: {pick.hash.slice(0, 32)}…</T>
          </View>
        </Tarjeta>
      </Seccion>
      <AvisoResponsable />
    </Pantalla>
  );
}
