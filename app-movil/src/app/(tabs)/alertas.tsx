/** Alertas: qué quieres que te avisemos y las alertas que hay ahora mismo. */
import { router } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, Switch, View } from 'react-native';

import { Segmentado, T, Tarjeta } from '../../componentes/Base';
import { Distintivo } from '../../componentes/Equipo';
import { Cargando, ErrorVista } from '../../componentes/Estados';
import { Icono, type NombreIcono } from '../../componentes/Icono';
import { Pantalla } from '../../componentes/Pantalla';
import { activarAvisos, desactivarAvisos, estadoAvisos, sincronizarAvisos, type EstadoAvisos } from '../../datos/avisos';
import { CONFIG, useDatos } from '../../datos/DatosContext';
import { usePrefsAlertas } from '../../datos/preferencias';
import { calcularAlertas, UMBRALES } from '../../logica/alertas';
import { cuando } from '../../logica/formato';
import { colores, espacio, fuentes, radio } from '../../tema';

const ORO = '#F5C542';

const TEXTO_AVISOS: Record<EstadoAvisos, string> = {
  activo: 'Te avisaremos al móvil de lo que elijas abajo.',
  apagado: 'Actívalas para recibir avisos en el móvil.',
  denegado: 'Las has bloqueado. Actívalas en Ajustes del iPhone → Notificaciones → CuotaClara.',
  instalar: 'Para recibir avisos, añade la app a la pantalla de inicio (Compartir → Añadir a pantalla de inicio) y ábrela desde el icono.',
  'no-soportado': 'Este navegador no permite avisos. En el iPhone, usa la app desde el icono de la pantalla de inicio.',
  'sin-configurar': 'Los avisos todavía no están configurados en el servidor.',
};

function Interruptor({ valor, alCambiar, etiqueta }: { valor: boolean; alCambiar: (v: boolean) => void; etiqueta: string }) {
  return (
    <Switch value={valor} onValueChange={alCambiar} accessibilityLabel={etiqueta}
      trackColor={{ false: colores.borde, true: colores.verde }} thumbColor="#FFFFFF"
      {...({ activeThumbColor: '#FFFFFF' } as object)} />
  );
}

function Fila({ icono, color, titulo, subtitulo, derecha, alPulsar, primera, children }: {
  icono: NombreIcono; color: string; titulo: string; subtitulo: string; derecha: ReactNode;
  alPulsar?: () => void; primera?: boolean; children?: ReactNode;
}) {
  const contenido = (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: espacio.m, minHeight: 64 }}>
      <View style={{ width: 44, alignItems: 'center' }}><Icono nombre={icono} color={color} relleno={icono === 'tendencia' ? undefined : color} tam={30} /></View>
      <View style={{ flex: 1, marginLeft: espacio.m, marginRight: espacio.s }}>
        <T v="subtitulo" style={{ fontSize: 16 }}>{titulo}</T>
        <T v="pequeno" style={{ marginTop: 2, color: colores.texto2 }} lineas={1}>{subtitulo}</T>
      </View>
      {derecha}
    </View>
  );
  return (
    <View style={{ borderTopWidth: primera ? 0 : 1, borderTopColor: colores.borde }}>
      {alPulsar ? <Pressable onPress={alPulsar} accessibilityRole="button">{contenido}</Pressable> : contenido}
      {children}
    </View>
  );
}

export default function Alertas() {
  const { datos, cargando, error, recargar } = useDatos();
  const [prefs, cambiar] = usePrefsAlertas();
  const [eligiendo, setEligiendo] = useState(false);
  const [avisos, setAvisos] = useState<EstadoAvisos | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [errorAvisos, setErrorAvisos] = useState<string | null>(null);
  useEffect(() => { estadoAvisos(CONFIG).then(setAvisos).catch(() => setAvisos('no-soportado')); }, []);
  // Con los avisos activos, cada cambio de preferencias se guarda para que lleguen solo los que quieres
  useEffect(() => {
    if (avisos === 'activo' && CONFIG) sincronizarAvisos(CONFIG, prefs).catch(() => undefined);
  }, [avisos, prefs]);
  const alternarAvisos = (encender: boolean) => {
    if (!CONFIG || ocupado) return;
    setOcupado(true);
    setErrorAvisos(null);
    // activarAvisos pide el permiso enseguida: tiene que ser dentro del toque
    (encender ? activarAvisos(CONFIG, prefs) : desactivarAvisos(CONFIG))
      .then(setAvisos)
      .catch(() => setErrorAvisos('No se han podido cambiar los avisos. Comprueba tu conexión y vuelve a intentarlo.'))
      .finally(() => setOcupado(false));
  };
  const alertas = useMemo(() => (datos ? calcularAlertas(datos, prefs, new Date()) : []), [datos, prefs]);
  if (!datos) return cargando ? <Cargando /> : <ErrorVista mensaje={error ?? ''} reintentar={recargar} />;

  const equipos = datos.analisis?.equipos.map((e) => e.nombre)
    ?? [...new Set(datos.partidos.flatMap((p) => [p.local, p.visitante]))].sort();
  const alternar = (n: string) =>
    cambiar({ favoritos: prefs.favoritos.includes(n) ? prefs.favoritos.filter((x) => x !== n) : [...prefs.favoritos, n] });
  const ahora = new Date();

  return (
    <Pantalla>
      <T v="titulo" style={{ marginBottom: espacio.xl }}>Alertas</T>

      <Tarjeta style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: espacio.l }}>
        <View style={{ width: 44, alignItems: 'center' }}><Icono nombre="campana" color={colores.azul} relleno={colores.azul} tam={34} /></View>
        <View style={{ flex: 1, marginLeft: espacio.m, marginRight: espacio.s }}>
          <T v="subtitulo" style={{ fontSize: 16 }}>{avisos === 'activo' ? 'Notificaciones activas' : 'Notificaciones'}</T>
          <T v="pequeno" style={{ marginTop: 2, color: colores.texto2 }}>{avisos ? TEXTO_AVISOS[avisos] : 'Comprobando…'}</T>
        </View>
        {(avisos === 'activo' || avisos === 'apagado') && (
          <Interruptor valor={avisos === 'activo'} alCambiar={alternarAvisos} etiqueta="Notificaciones en el móvil" />
        )}
      </Tarjeta>
      {errorAvisos && <T v="pequeno" style={{ marginTop: espacio.s, color: colores.rojo }}>{errorAvisos}</T>}

      <T v="subtitulo" style={{ marginTop: espacio.xl, marginBottom: espacio.m }}>Mis alertas</T>
      <Tarjeta style={{ paddingVertical: 0 }}>
        <Fila primera icono="tendencia" color="#7FB0FF" titulo="Cambio de cuotas"
          subtitulo={`Cuando una cuota varíe más de un ${prefs.umbral} %`}
          derecha={<Interruptor valor={prefs.cambios} alCambiar={(v) => cambiar({ cambios: v })} etiqueta="Alertas de cambio de cuotas" />}>
          {prefs.cambios && (
            <View style={{ paddingBottom: espacio.m, marginLeft: 44 + espacio.m, flexDirection: 'row', alignItems: 'center', gap: espacio.s }}>
              <T v="pequeno">Desde</T>
              <Segmentado opciones={UMBRALES.map((u) => ({ clave: String(u), texto: `${u} %` }))}
                valor={String(prefs.umbral)} alCambiar={(u) => cambiar({ umbral: Number(u) })} />
            </View>
          )}
        </Fila>
        <Fila icono="trofeo" color={ORO} titulo="Picks destacados" subtitulo="Los picks de la jornada de nuestro modelo"
          derecha={<Interruptor valor={prefs.picks} alCambiar={(v) => cambiar({ picks: v })} etiqueta="Alertas de picks" />} />
        <Fila icono="estrella" color={ORO} titulo="Partidos favoritos"
          subtitulo={prefs.favoritos.length ? prefs.favoritos.join(', ') : 'Elige tus equipos'}
          alPulsar={() => setEligiendo(!eligiendo)}
          derecha={<View style={{ transform: [{ rotate: eligiendo ? '90deg' : '0deg' }] }}><Icono nombre="flecha" color={colores.texto3} tam={20} /></View>}>
          {eligiendo && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: espacio.s, paddingBottom: espacio.l }}>
              {equipos.map((n) => {
                const activo = prefs.favoritos.includes(n);
                return (
                  <Pressable key={n} onPress={() => alternar(n)} accessibilityRole="checkbox" accessibilityState={{ checked: activo }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, minHeight: 40,
                      borderRadius: radio.pill, borderWidth: 1, borderColor: activo ? ORO : colores.borde,
                      backgroundColor: activo ? 'rgba(245,197,66,0.12)' : colores.superficie2 }}>
                    <Distintivo nombre={n} tam={22} />
                    <T v="pequeno" style={{ color: colores.texto }}>{n}</T>
                  </Pressable>
                );
              })}
            </View>
          )}
        </Fila>
      </Tarjeta>

      <T v="subtitulo" style={{ marginTop: espacio.xl, marginBottom: espacio.m }}>Próximas alertas</T>
      {alertas.length === 0 ? (
        <Tarjeta>
          <T>No hay alertas ahora mismo.</T>
          <T v="pequeno" style={{ marginTop: espacio.xs }}>
            {prefs.favoritos.length ? '' : 'Elige tus equipos favoritos para ver aquí sus partidos. '}
            Las alertas se revisan cuando se actualizan las cuotas.
          </T>
        </Tarjeta>
      ) : alertas.map((a) => (
        <Tarjeta key={a.clave} alPulsar={() => router.push(a.ruta as never)} etiquetaAccesible={`${a.local} contra ${a.visitante}. ${a.detalle}`}
          style={{ marginBottom: espacio.s, flexDirection: 'row', alignItems: 'center', paddingVertical: espacio.m }}>
          <Distintivo nombre={a.local} tam={40} />
          <View style={{ flex: 1, marginLeft: espacio.m, marginRight: espacio.s }}>
            <T v="subtitulo" style={{ fontSize: 15 }} lineas={1}>{a.local} vs {a.visitante}</T>
            <T v="pequeno" style={{ color: colores.texto2, marginTop: 2 }} lineas={2}>{a.detalle}</T>
            <T v="pequeno" style={{ marginTop: 2, fontFamily: fuentes.media }}>{cuando(a.fecha, ahora)}</T>
          </View>
          <Icono nombre={a.tipo === 'pick' ? 'trofeo' : a.tipo === 'cambio' ? 'tendencia' : 'campana'}
            color={a.tipo === 'cambio' ? '#7FB0FF' : ORO} tam={24} />
        </Tarjeta>
      ))}
      <T v="pequeno" style={{ marginTop: espacio.s }}>
        Las cuotas se revisan martes, jueves, viernes y sábado por la mañana: es cuando llegan los avisos.
        Si activas las notificaciones, tus preferencias se guardan también en nuestro servidor para saber qué avisarte.
      </T>
    </Pantalla>
  );
}
