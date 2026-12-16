/** Inicio: pick destacado, picks de la jornada, próximos partidos y rendimiento. */
import { router } from 'expo-router';
import { Image, Pressable, View } from 'react-native';

import { Barra, Boton, ChipCategoria, Seccion, T, Tarjeta } from '../../componentes/Base';
import { AvisoResponsable, Cargando, ErrorVista, Vacio } from '../../componentes/Estados';
import { Icono } from '../../componentes/Icono';
import { FilaCambio } from '../../componentes/Cambios';
import { AvisoDatos, Pantalla } from '../../componentes/Pantalla';
import { TarjetaPartido, TarjetaPick } from '../../componentes/Tarjetas';
import { useDatos } from '../../datos/DatosContext';
import { conSigno, cuota, fechaHoraCompleta, fechaPartido, numero, porcentaje } from '../../logica/formato';
import { cambiosDestacados, movimientoDePartido } from '../../logica/movimientos';
import { pickDePartido, pickDestacado, picksDeLaJornada, proximosPartidos } from '../../logica/picks';
import { colores, espacio, fuentes } from '../../tema';

function VerTodo({ a }: { a: '/partidos' | '/historial' }) {
  return (
    <Pressable onPress={() => router.navigate(a)} accessibilityRole="link" hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center' }}>
      <T v="pequeno" style={{ color: colores.azul }}>Ver todo</T>
      <Icono nombre="flecha" color={colores.azul} tam={16} />
    </Pressable>
  );
}

export default function Inicio() {
  const { datos, cargando, error, recargar } = useDatos();
  if (!datos) return cargando ? <Cargando /> : <ErrorVista mensaje={error ?? ''} reintentar={recargar} />;

  const ahora = new Date();
  const jornada = picksDeLaJornada(datos.picks, ahora);
  const destacado = pickDestacado(jornada);
  const resto = jornada.filter((p) => p.id !== destacado?.id);
  const proximos = proximosPartidos(datos.partidos, ahora).slice(0, 3);
  const est = datos.estadisticas;
  const cambios = cambiosDestacados(datos.analisis, datos.partidos, ahora).slice(0, 4);

  return (
    <Pantalla>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: espacio.xl }}>
        <Image source={require('../../../assets/icon.png')} style={{ width: 36, height: 36, borderRadius: 9 }} />
        <View style={{ marginLeft: espacio.m }}>
          <T v="titulo" style={{ fontSize: 24, lineHeight: 28 }}>CuotasApp</T>
          {datos.actualizado && <T v="pequeno">Cuotas actualizadas el {fechaHoraCompleta(datos.actualizado).slice(0, 16)}</T>}
        </View>
      </View>
      <AvisoDatos />

      {destacado ? (
        <Tarjeta style={{ borderColor: colores.azul, backgroundColor: colores.superficie2, padding: espacio.xl }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s }}>
            <View style={{ backgroundColor: colores.verde, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 }}>
              <T v="etiqueta" style={{ color: '#04140D', fontFamily: fuentes.media }}>PICK DESTACADO</T>
            </View>
            <ChipCategoria categoria={destacado.categoria} />
          </View>
          <T v="pequeno" style={{ marginTop: espacio.l, color: colores.texto2 }}>{destacado.local}  vs  {destacado.visitante} · {fechaPartido(destacado.fecha_partido)}</T>
          <T v="titulo" style={{ marginTop: espacio.xs, fontSize: 24, lineHeight: 29 }}>{destacado.texto}</T>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', marginTop: espacio.l }}>
            <View style={{ flex: 1 }}>
              <T style={{ fontFamily: fuentes.negrita, fontSize: 46, lineHeight: 50, color: colores.verde, letterSpacing: -1 }}>{porcentaje(destacado.probabilidad)}</T>
              <T v="pequeno">probabilidad según el modelo</T>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T v="numero" style={{ fontSize: 28, lineHeight: 32 }}>{cuota(destacado.cuota)}</T>
              <T v="pequeno">{destacado.casa} · valor {conSigno(destacado.valor, 1, ' %')}</T>
            </View>
          </View>
          <View style={{ marginTop: espacio.m }}><Barra porcentaje={destacado.probabilidad} alto={8} /></View>
          <View style={{ marginTop: espacio.xl }}>
            <Boton texto="Ver análisis" alPulsar={() => router.push(`/pick/${destacado.id}`)} />
          </View>
        </Tarjeta>
      ) : (
        <Tarjeta>
          <Vacio titulo="Hoy no hay pick" texto="Esta jornada ninguna apuesta tiene valor suficiente. Es mejor no apostar que forzar un pick." />
        </Tarjeta>
      )}

      {resto.length > 0 && (
        <Seccion titulo="Más picks de la jornada">
          {resto.map((p) => <TarjetaPick key={p.id} pick={p} />)}
        </Seccion>
      )}

      {cambios.length > 0 && (
        <Seccion titulo="Cambios de cuota">
          {cambios.map((c) => <FilaCambio key={`${c.movimiento.fecha}${c.movimiento.local}${c.resultado}`} cambio={c} />)}
          <T v="pequeno">Desde la primera cuota que vimos. Si baja, las casas lo ven más probable.</T>
        </Seccion>
      )}

      <Seccion titulo="Próximos partidos" accion={<VerTodo a="/partidos" />}>
        {proximos.length ? proximos.map((p) => (
          <TarjetaPartido key={`${p.fecha}${p.local}`} partido={p} tienePick={!!pickDePartido(p, datos.picks)}
            movimiento={movimientoDePartido(datos.analisis, p)} />
        )) : <T>No hay partidos con cuotas ahora mismo.</T>}
      </Seccion>

      <Seccion titulo="Rendimiento" accion={<VerTodo a="/historial" />}>
        <Tarjeta style={{ flexDirection: 'row' }}>
          {[
            ['Picks', String(est.picks)],
            ['Acierto', porcentaje(est.acierto_pct)],
            ['Yield', est.yield_pct === null ? '–' : conSigno(est.yield_pct, 1, ' %')],
          ].map(([t, v]) => (
            <View key={t} style={{ flex: 1 }}>
              <T v="pequeno">{t}</T>
              <T v="numero" style={{ marginTop: 2 }}>{v}</T>
            </View>
          ))}
        </Tarjeta>
        {est.aciertos + est.fallos === 0 && (
          <T v="pequeno" style={{ marginTop: espacio.s }}>
            {numero(est.pendientes, 0)} picks pendientes. Los resultados se apuntan cuando terminan los partidos.
          </T>
        )}
      </Seccion>

      <AvisoResponsable />
    </Pantalla>
  );
}
