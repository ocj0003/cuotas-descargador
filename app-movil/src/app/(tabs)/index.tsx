/**
 * Inicio con estilo de casa de apuestas: deportes y días arriba, pick destacado como banner,
 * picks y cambios de cuota en carrusel y la lista de partidos con las cajas 1 X 2.
 * Pulsar una cuota NO apuesta: abre el análisis del partido (la app no permite apostar).
 */
import { router } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';

import { Barra, ChipCategoria, T } from '../../componentes/Base';
import { COLOR_BAJA, COLOR_SUBE } from '../../componentes/Cambios';
import { Distintivo } from '../../componentes/Equipo';
import { AvisoResponsable, Cargando, ErrorVista, Vacio } from '../../componentes/Estados';
import { Icono } from '../../componentes/Icono';
import { AvisoDatos, Pantalla } from '../../componentes/Pantalla';
import { useDatos } from '../../datos/DatosContext';
import { usePerfil } from '../../datos/perfil';
import type { MovimientoPartido, Partido, Pick } from '../../datos/tipos';
import { coloresEquipo, conSigno, cuota, fechaHoraCompleta, fechaPartido, hora, iniciales, numero, porcentaje } from '../../logica/formato';
import { ListaTenis } from '../../componentes/Tenis';
import { filtrarLiga, ligasDe, nombreCortoLiga, tieneModelo } from '../../logica/ligas';
import { cambiosDestacados, movimientoDePartido, nombreResultado, type Cambio } from '../../logica/movimientos';
import { idPartido, partidosPorDia, pickDePartido, pickDestacado, picksDeLaJornada, proximosPartidos } from '../../logica/picks';
import { colores, espacio, fuentes, radio } from '../../tema';

/** Por debajo de este cambio (%) la caja de cuota no se marca, para no llenarla de ruido. */
const CAMBIO_MINIMO = 3;
const TODOS = 'todos';

/** Fila que se desliza de lado y llega hasta el borde de la pantalla. */
function Carrusel({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -espacio.l }}
      contentContainerStyle={{ paddingHorizontal: espacio.l, gap: espacio.s + 2 }}>
      {children}
    </ScrollView>
  );
}

function Titulo({ texto, derecha }: { texto: string; derecha?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: espacio.xl, marginBottom: espacio.m }}>
      <T v="subtitulo" style={{ fontFamily: fuentes.negrita }}>{texto}</T>
      {derecha}
    </View>
  );
}

function Ficha({ texto, activa, desactivada, icono, alPulsar }: {
  texto: string; activa?: boolean; desactivada?: boolean; icono?: ReactNode; alPulsar?: () => void;
}) {
  return (
    <Pressable onPress={alPulsar} disabled={desactivada || !alPulsar} accessibilityRole="button" accessibilityState={{ disabled: !!desactivada, selected: !!activa }}
      style={({ pressed }) => [{ height: 38, paddingHorizontal: 16, borderRadius: radio.pill, flexDirection: 'row', alignItems: 'center', gap: 6,
        backgroundColor: activa ? colores.azul : desactivada ? 'transparent' : colores.superficie, borderWidth: activa ? 0 : 1, borderColor: colores.borde }, pressed && { opacity: 0.8 }]}>
      {icono}
      <T style={{ fontFamily: activa ? fuentes.negrita : fuentes.media, fontSize: 14, color: activa ? '#FFFFFF' : desactivada ? colores.texto3 : colores.texto }}>{texto}</T>
    </Pressable>
  );
}

function Destacado({ pick }: { pick: Pick }) {
  const casa = pick.detalle?.prob_casa;
  return (
    <Pressable onPress={() => router.push(`/pick/${pick.id}`)} accessibilityRole="button" accessibilityLabel={`Pick destacado: ${pick.texto}, cuota ${cuota(pick.cuota)}`}
      style={({ pressed }) => [{ marginTop: espacio.l, borderRadius: 18, backgroundColor: colores.superficie, borderWidth: 1, borderColor: colores.verde, overflow: 'hidden' }, pressed && { opacity: 0.9 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colores.verde }}>
        <T style={{ fontFamily: fuentes.negrita, fontSize: 12, letterSpacing: 0.6, color: '#04140D' }}>★ PICK DESTACADO</T>
        <T style={{ fontFamily: fuentes.media, fontSize: 12, color: '#04140D' }}>Valor {conSigno(pick.valor, 1, ' %')}</T>
      </View>
      <View style={{ padding: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T v="pequeno" style={{ color: colores.texto2 }}>{pick.liga} · {fechaPartido(pick.fecha_partido)}</T>
          <ChipCategoria categoria={pick.categoria} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: espacio.m }}>
          <Distintivo nombre={pick.local} tam={34} />
          <T style={{ flex: 1, fontFamily: fuentes.media, fontSize: 16, color: colores.texto }} lineas={2}>
            {pick.local} <T style={{ color: colores.texto3, fontSize: 14 }}>vs</T> {pick.visitante}
          </T>
          <Distintivo nombre={pick.visitante} tam={34} />
        </View>
        <T v="titulo" style={{ marginTop: espacio.m, fontSize: 22, lineHeight: 27 }}>{pick.texto}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.m, marginTop: espacio.m }}>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: fuentes.negrita, fontSize: 34, lineHeight: 38, color: colores.verde }}>{porcentaje(pick.probabilidad)}</T>
            <T v="pequeno" style={{ color: colores.texto2 }}>según el modelo{casa ? ` · casa ${porcentaje(casa)}` : ''}</T>
            <View style={{ marginTop: espacio.s }}><Barra porcentaje={pick.probabilidad} alto={6} /></View>
          </View>
          <View style={{ minWidth: 92, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colores.superficie2, borderWidth: 1, borderColor: colores.azul, alignItems: 'center' }}>
            <T v="pequeno" style={{ fontSize: 11, color: colores.texto2 }}>Mejor cuota</T>
            <T style={{ fontFamily: fuentes.negrita, fontSize: 24, lineHeight: 28, color: colores.texto }}>{cuota(pick.cuota)}</T>
            <T v="pequeno" style={{ fontSize: 11, color: colores.texto2 }}>{pick.casa}</T>
          </View>
        </View>
        <View style={{ marginTop: espacio.m, height: 46, borderRadius: radio.pill, backgroundColor: colores.azul, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ fontFamily: fuentes.media, fontSize: 15, color: '#FFFFFF' }}>Ver análisis</T>
        </View>
      </View>
    </Pressable>
  );
}

function MiniPick({ pick }: { pick: Pick }) {
  return (
    <Pressable onPress={() => router.push(`/pick/${pick.id}`)} accessibilityRole="button" accessibilityLabel={`${pick.texto}, cuota ${cuota(pick.cuota)}`}
      style={({ pressed }) => [{ width: 236, padding: 12, borderRadius: 14, backgroundColor: colores.superficie, borderWidth: 1, borderColor: colores.borde }, pressed && { opacity: 0.85 }]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T v="pequeno" style={{ fontSize: 11, color: colores.texto2 }}>{nombreCortoLiga(pick.liga)} · {fechaPartido(pick.fecha_partido)}</T>
        <T v="pequeno" style={{ fontSize: 11, color: colores.verde, fontFamily: fuentes.media }}>Valor {conSigno(pick.valor, 1, ' %')}</T>
      </View>
      <T v="pequeno" style={{ marginTop: 6, color: colores.texto2 }} lineas={1}>{pick.local} vs {pick.visitante}</T>
      <T style={{ marginTop: 4, fontFamily: fuentes.media, fontSize: 15, lineHeight: 20, color: colores.texto, minHeight: 40 }} lineas={2}>{pick.texto}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
        <T v="pequeno" style={{ color: colores.texto2 }}>
          <T style={{ fontFamily: fuentes.negrita, color: colores.verde, fontSize: 16 }}>{porcentaje(pick.probabilidad)}</T> prob.
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 8, backgroundColor: colores.superficie2 }}>
          <T style={{ fontFamily: fuentes.negrita, fontSize: 15, color: colores.texto }}>{cuota(pick.cuota)}</T>
          <T v="pequeno" style={{ fontSize: 11, color: colores.texto2 }}>{pick.casa}</T>
        </View>
      </View>
    </Pressable>
  );
}

function MiniCambio({ c }: { c: Cambio }) {
  const m = c.movimiento;
  const baja = c.pct < 0;
  return (
    <Pressable onPress={() => router.push(`/partido/${encodeURIComponent(idPartido(m))}`)} accessibilityRole="button"
      accessibilityLabel={`${nombreResultado(m, c.resultado)}: de ${cuota(c.de)} a ${cuota(c.a)}`}
      style={({ pressed }) => [{ paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colores.superficie, borderWidth: 1, borderColor: colores.borde }, pressed && { opacity: 0.85 }]}>
      <T v="pequeno" style={{ color: colores.texto2 }} lineas={1}>{m.local} - {m.visitante}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
        <T style={{ fontFamily: fuentes.negrita, color: colores.texto, fontSize: 14 }}>{c.resultado}</T>
        <T v="pequeno" style={{ textDecorationLine: 'line-through', fontSize: 14 }}>{cuota(c.de)}</T>
        <T style={{ fontFamily: fuentes.negrita, color: colores.texto, fontSize: 14 }}>{cuota(c.a)}</T>
        <T style={{ fontFamily: fuentes.media, fontSize: 14, color: baja ? COLOR_BAJA : COLOR_SUBE }}>{baja ? '▼' : '▲'} {numero(Math.abs(c.pct))} %</T>
      </View>
    </Pressable>
  );
}

function CajaCuota({ valor, pct }: { valor: number; pct: number }) {
  const marcada = Math.abs(pct) >= CAMBIO_MINIMO;
  const color = pct < 0 ? COLOR_BAJA : COLOR_SUBE;
  return (
    <View style={{ width: 58, height: 52, borderRadius: 10, backgroundColor: colores.superficie2, borderWidth: 1, borderColor: marcada ? color : colores.borde, alignItems: 'center', justifyContent: 'center' }}>
      <T style={{ fontFamily: fuentes.negrita, fontSize: 15, color: colores.texto }}>{valor ? cuota(valor) : '–'}</T>
      {marcada && <T style={{ fontFamily: fuentes.media, fontSize: 10, lineHeight: 13, color }}>{pct < 0 ? '▼' : '▲'}{numero(Math.abs(pct), 0)}%</T>}
    </View>
  );
}

function FilaPartido({ partido, tienePick, mov, conLiga }: { partido: Partido; tienePick: boolean; mov?: MovimientoPartido; conLiga?: boolean }) {
  const cuotas: [string, number, number][] = [
    ['1', partido.mejor_local.cuota, mov?.cambio_pct['1'] ?? 0],
    ['X', partido.mejor_empate.cuota, mov?.cambio_pct.X ?? 0],
    ['2', partido.mejor_visitante.cuota, mov?.cambio_pct['2'] ?? 0],
  ];
  return (
    <Pressable onPress={() => router.push(`/partido/${encodeURIComponent(idPartido(partido))}`)} accessibilityRole="button"
      accessibilityLabel={`${partido.local} contra ${partido.visitante}, ${hora(partido.fecha)}. Cuotas 1 ${cuota(partido.mejor_local.cuota)}, X ${cuota(partido.mejor_empate.cuota)}, 2 ${cuota(partido.mejor_visitante.cuota)}`}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, paddingVertical: 12, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: colores.borde }, pressed && { backgroundColor: colores.superficie2 }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T v="pequeno" style={{ fontSize: 11, color: colores.texto2 }}>{hora(partido.fecha)}{conLiga ? ` · ${nombreCortoLiga(partido.liga)}` : ''}</T>
          {tienePick && (
            <View style={{ paddingHorizontal: 6, paddingVertical: 1, borderRadius: 5, backgroundColor: colores.verde }}>
              <T style={{ fontFamily: fuentes.negrita, fontSize: 10, lineHeight: 14, color: '#04140D' }}>PICK</T>
            </View>
          )}
        </View>
        {[partido.local, partido.visitante].map((n) => (
          <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: coloresEquipo(n)[0], borderWidth: 1, borderColor: coloresEquipo(n)[1] }} />
            <T style={{ fontFamily: fuentes.media, fontSize: 14, color: colores.texto, flexShrink: 1 }} lineas={2}>{n}</T>
          </View>
        ))}
      </View>
      {cuotas.map(([r, v, pct]) => <CajaCuota key={r} valor={v} pct={pct} />)}
    </Pressable>
  );
}

export default function Inicio() {
  const { datos, cargando, error, recargar } = useDatos();
  const [perfil] = usePerfil();
  const [dia, setDia] = useState<string | null>(null);
  const [ligaElegida, setLiga] = useState<string | null>(null);
  const [deporte, setDeporte] = useState<'futbol' | 'tenis'>('futbol');
  const ahora = useMemo(() => new Date(), [datos]);
  const proximos = useMemo(() => (datos ? proximosPartidos(datos.partidos, ahora) : []), [datos, ahora]);
  const ligas = useMemo(() => ligasDe(proximos), [proximos]);
  // Si la liga elegida se queda sin partidos, se vuelve a "todas"
  const liga = ligaElegida && ligas.includes(ligaElegida) ? ligaElegida : null;
  const dias = useMemo(() => partidosPorDia(filtrarLiga(proximos, liga)), [proximos, liga]);
  if (!datos) return cargando ? <Cargando /> : <ErrorVista mensaje={error ?? ''} reintentar={recargar} />;

  const jornada = filtrarLiga(picksDeLaJornada(datos.picks, ahora), liga);
  const destacado = pickDestacado(jornada);
  const resto = jornada.filter((p) => p.id !== destacado?.id);
  const cambios = cambiosDestacados(datos.analisis, filtrarLiga(datos.partidos, liga), ahora).slice(0, 6);
  const conLiga = !liga && ligas.length > 1;
  // La Champions no tiene picks: con ella elegida no se enseña el apartado
  const mostrarPicks = !liga || tieneModelo(liga);
  const elegirLiga = (l: string | null) => { setDeporte('futbol'); setLiga(l); setDia(null); };
  const futbol = deporte === 'futbol';
  const elegido = dia ?? dias[0]?.clave ?? TODOS;
  const visibles = elegido === TODOS ? dias : dias.filter((d) => d.clave === elegido);
  const pestanas = [...dias.slice(0, 3).map((d) => ({ clave: d.clave, texto: d.corto })), { clave: TODOS, texto: 'Todos' }];

  return (
    <Pantalla>
      {/* Cabecera */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Image source={require('../../../assets/icon.png')} style={{ width: 34, height: 34, borderRadius: 9 }} accessibilityIgnoresInvertColors />
        <View style={{ flex: 1 }}>
          <T style={{ fontFamily: fuentes.negrita, fontSize: 19, color: colores.texto }}>CuotaClara</T>
          {datos.actualizado && <T v="pequeno" style={{ fontSize: 11 }} lineas={1}>Cuotas actualizadas {fechaHoraCompleta(datos.actualizado).slice(0, 5)} · {fechaHoraCompleta(datos.actualizado).slice(11, 16)}</T>}
        </View>
        <Pressable onPress={() => router.navigate('/alertas')} accessibilityRole="button" accessibilityLabel="Alertas"
          style={{ width: 44, height: 44, borderRadius: 12, borderWidth: 1, borderColor: colores.borde, backgroundColor: colores.superficie, alignItems: 'center', justifyContent: 'center' }}>
          <Icono nombre="campana" color={colores.texto} tam={22} />
        </Pressable>
        <Pressable onPress={() => router.navigate('/ajustes')} accessibilityRole="button" accessibilityLabel="Mi perfil"
          style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colores.azul, alignItems: 'center', justifyContent: 'center' }}>
          {perfil.nombre
            ? <T style={{ fontFamily: fuentes.negrita, fontSize: 15, color: '#FFFFFF' }}>{iniciales(perfil.nombre)}</T>
            : <Icono nombre="usuario" color="#FFFFFF" tam={22} />}
        </Pressable>
      </View>

      {/* Deportes */}
      <View style={{ marginTop: espacio.l }}>
        <Carrusel>
          <Ficha texto="Fútbol" activa={futbol && !liga} alPulsar={() => elegirLiga(null)}
            icono={<Icono nombre="partidos" color={futbol && !liga ? '#FFFFFF' : colores.texto} tam={16} />} />
          {ligas.map((l) => <Ficha key={l} texto={nombreCortoLiga(l)} activa={futbol && liga === l} alPulsar={() => elegirLiga(l)} />)}
          <Ficha texto="Tenis" activa={!futbol} alPulsar={() => setDeporte('tenis')} />
          <Ficha texto="NBA · pronto" desactivada />
        </Carrusel>
      </View>

      {!futbol ? (
        <>
          <View style={{ marginTop: espacio.m }}><AvisoDatos /></View>
          <ListaTenis lista={datos.tenis} ahora={ahora} />
        </>
      ) : (<>
      {/* Días */}
      {dias.length > 0 && (
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', marginTop: espacio.m, borderBottomWidth: 1, borderBottomColor: colores.borde }}>
          {pestanas.map((p) => {
            const activa = p.clave === elegido;
            return (
              <Pressable key={p.clave} onPress={() => setDia(p.clave)} accessibilityRole="tab" accessibilityState={{ selected: activa }}
                style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 3, borderBottomColor: activa ? colores.verde : 'transparent' }}>
                <T style={{ fontFamily: activa ? fuentes.negrita : fuentes.media, fontSize: 14, color: activa ? colores.texto : colores.texto3 }}>{p.texto}</T>
              </Pressable>
            );
          })}
        </View>
      )}

      <View style={{ marginTop: espacio.m }}><AvisoDatos /></View>

      {/* Pick destacado */}
      {!mostrarPicks ? null : destacado ? <Destacado pick={destacado} /> : (
        <View style={{ marginTop: espacio.l, borderRadius: 18, backgroundColor: colores.superficie, borderWidth: 1, borderColor: colores.borde }}>
          <Vacio titulo="Hoy no hay pick" texto="Esta jornada ninguna apuesta tiene valor suficiente. Es mejor no apostar que forzar un pick." />
        </View>
      )}

      {/* Más picks */}
      {mostrarPicks && resto.length > 0 && (
        <>
          <Titulo texto="Picks de la jornada" derecha={
            <Pressable onPress={() => router.navigate('/historial')} accessibilityRole="link" hitSlop={10}>
              <T v="pequeno" style={{ color: colores.azul }}>Ver todos ›</T>
            </Pressable>} />
          <Carrusel>{resto.map((p) => <MiniPick key={p.id} pick={p} />)}</Carrusel>
        </>
      )}

      {/* Cambios de cuota */}
      {cambios.length > 0 && (
        <>
          <Titulo texto="Cambios de cuota" derecha={<T v="pequeno">desde la 1.ª cuota</T>} />
          <Carrusel>{cambios.map((c) => <MiniCambio key={`${c.movimiento.fecha}${c.movimiento.local}${c.resultado}`} c={c} />)}</Carrusel>
        </>
      )}

      {/* Partidos con cajas 1 X 2 */}
      {visibles.length ? visibles.map((d) => (
        <View key={d.clave}>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: espacio.xl, marginBottom: espacio.s }}>
            <T v="subtitulo" style={{ flex: 1, fontFamily: fuentes.negrita }}>{d.largo}</T>
            {['1', 'X', '2'].map((r) => <T key={r} v="pequeno" style={{ width: 58, marginLeft: espacio.s, textAlign: 'center', fontFamily: fuentes.media }}>{r}</T>)}
            <View style={{ width: 14 }} />
          </View>
          <View style={{ borderRadius: 16, backgroundColor: colores.superficie, borderWidth: 1, borderColor: colores.borde, overflow: 'hidden', marginTop: -1 }}>
            {d.partidos.map((p) => (
              <FilaPartido key={`${p.fecha}${p.local}`} partido={p} tienePick={!!pickDePartido(p, datos.picks)} mov={movimientoDePartido(datos.analisis, p)} conLiga={conLiga} />
            ))}
          </View>
        </View>
      )) : (
        <View style={{ marginTop: espacio.xl }}><T>No hay partidos con cuotas ahora mismo.</T></View>
      )}
      {visibles.length > 0 && (
        <T v="pequeno" style={{ marginTop: espacio.s }}>
          Mejor cuota entre bet365, Winamax y Betway. Pulsa un partido para ver el análisis. Si una cuota baja, las casas lo ven más probable.
        </T>
      )}
      {elegido !== TODOS && dias.length > 1 && (
        <Pressable onPress={() => router.navigate('/partidos')} accessibilityRole="link" style={{ marginTop: espacio.m, alignSelf: 'flex-start' }} hitSlop={10}>
          <T v="pequeno" style={{ color: colores.azul }}>Ver todos los partidos ›</T>
        </Pressable>
      )}
      </>)}

      <AvisoResponsable />
    </Pantalla>
  );
}
