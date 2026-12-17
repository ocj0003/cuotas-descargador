/** Mi perfil: tu nombre, el plan, y la información de la app (cómo funciona, privacidad, ayuda). */
import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, TextInput, View } from 'react-native';

import { Chip, T, Tarjeta } from '../../componentes/Base';
import { Icono, type NombreIcono } from '../../componentes/Icono';
import { Pantalla } from '../../componentes/Pantalla';
import { desactivarAvisos } from '../../datos/avisos';
import { useCuenta } from '../../datos/CuentaContext';
import { CONFIG } from '../../datos/DatosContext';
import { borrarDatosLocales, usePerfil } from '../../datos/perfil';
import { nombrePlan } from '../../logica/cuenta';
import { iniciales, mesAnio } from '../../logica/formato';
import { colores, espacio, fuentes, radio } from '../../tema';

function Enlace({ texto, url }: { texto: string; url: string }) {
  return (
    <Pressable onPress={() => Linking.openURL(url)} accessibilityRole="link" hitSlop={8}>
      <T style={{ color: colores.azul }}>{texto}</T>
    </Pressable>
  );
}

/** Fila del menú: o lleva a otra pantalla (a) o se despliega y enseña su contenido. */
function Opcion({ icono, titulo, a, primera, children }: { icono: NombreIcono; titulo: string; a?: '/historial' | '/alertas' | '/pro'; primera?: boolean; children?: ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <View style={{ borderTopWidth: primera ? 0 : 1, borderTopColor: colores.borde }}>
      <Pressable onPress={() => (a ? (a === '/pro' ? router.push(a) : router.navigate(a)) : setAbierto(!abierto))} accessibilityRole="button"
        accessibilityState={a ? undefined : { expanded: abierto }}
        style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: espacio.l }, pressed && { opacity: 0.7 }]}>
        <Icono nombre={icono} color={colores.texto2} tam={22} />
        <T style={{ flex: 1, marginLeft: espacio.m, color: colores.texto, fontSize: 16 }}>{titulo}</T>
        <View style={{ transform: [{ rotate: abierto ? '90deg' : '0deg' }] }}><Icono nombre="flecha" color={colores.texto3} tam={20} /></View>
      </Pressable>
      {abierto && <View style={{ paddingHorizontal: espacio.l, paddingBottom: espacio.l, gap: espacio.s }}>{children}</View>}
    </View>
  );
}

export default function Perfil() {
  const [perfil, cambiarNombre] = usePerfil();
  const cuenta = useCuenta();
  const pro = cuenta.plan !== 'free';
  const [editando, setEditando] = useState(false);
  const [borrar, setBorrar] = useState<'no' | 'confirmar' | 'hecho'>('no');
  const nombre = perfil.nombre || 'Tu nombre';

  const borrarTodo = async () => {
    if (borrar !== 'confirmar') return setBorrar('confirmar');
    if (CONFIG) await desactivarAvisos(CONFIG).catch(() => undefined);
    await cuenta.salir().catch(() => undefined);
    await borrarDatosLocales().catch(() => undefined);
    setBorrar('hecho');
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.reload();
  };

  return (
    <Pantalla conRecarga={false}>
      <T v="subtitulo" style={{ textAlign: 'center', marginBottom: espacio.xl }}>Mi perfil</T>

      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: espacio.xl }}>
        <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: '#5B6B9A', alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ fontFamily: fuentes.negrita, fontSize: 28, color: '#FFFFFF' }}>{perfil.nombre ? iniciales(perfil.nombre) : '?'}</T>
        </View>
        <View style={{ flex: 1, marginLeft: espacio.l }}>
          {editando ? (
            <TextInput autoFocus defaultValue={perfil.nombre} placeholder="Escribe tu nombre" placeholderTextColor={colores.texto3}
              maxLength={40} returnKeyType="done" accessibilityLabel="Tu nombre"
              onChangeText={cambiarNombre} onSubmitEditing={() => setEditando(false)} onBlur={() => setEditando(false)}
              style={{ fontFamily: fuentes.negrita, fontSize: 20, color: colores.texto, borderBottomWidth: 1, borderBottomColor: colores.azul, paddingVertical: 4 }} />
          ) : (
            <Pressable onPress={() => setEditando(true)} accessibilityRole="button" accessibilityLabel="Cambiar tu nombre">
              <T style={{ fontFamily: fuentes.negrita, fontSize: 20, color: perfil.nombre ? colores.texto : colores.texto3 }} lineas={1}>{nombre}</T>
              {!perfil.nombre && <T v="pequeno" style={{ color: colores.azul }}>Toca para ponerlo</T>}
            </Pressable>
          )}
          {perfil.desde && <T v="pequeno" style={{ marginTop: 2 }}>Usuario desde {mesAnio(perfil.desde)}</T>}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: espacio.s, marginTop: espacio.s }}>
            <Chip texto={nombrePlan(cuenta.plan).toUpperCase()} fondo={pro ? colores.verdeSuave : colores.azulSuave} color={pro ? colores.verde : '#7FB0FF'} />
            <T v="pequeno">{pro ? 'Gracias por apoyar CuotasApp' : 'Acceso completo durante el lanzamiento'}</T>
          </View>
        </View>
      </View>

      {cuenta.estado !== 'no-disponible' && (
        <Tarjeta style={{ marginBottom: espacio.l }}>
          {cuenta.estado === 'dentro' ? (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Icono nombre="correo" color={colores.verde} tam={22} />
              <View style={{ flex: 1, marginLeft: espacio.m }}>
                <T v="pequeno">Has entrado como</T>
                <T style={{ color: colores.texto }} lineas={1}>{cuenta.sesion?.usuario.email}</T>
              </View>
              <Pressable onPress={() => cuenta.salir()} accessibilityRole="button" hitSlop={10}>
                <T style={{ color: colores.azul }}>Salir</T>
              </Pressable>
            </View>
          ) : (
            <Pressable onPress={() => router.push('/entrar')} accessibilityRole="button" disabled={cuenta.estado === 'cargando'}
              style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center' }, pressed && { opacity: 0.7 }]}>
              <Icono nombre="correo" color={colores.azul} tam={22} />
              <View style={{ flex: 1, marginLeft: espacio.m }}>
                <T style={{ color: colores.texto, fontFamily: fuentes.media }}>Entrar con tu email</T>
                <T v="pequeno">Para guardar tu plan PRO aunque cambies de móvil</T>
              </View>
              <Icono nombre="flecha" color={colores.texto3} tam={20} />
            </Pressable>
          )}
          {cuenta.errorPlan && <T v="pequeno" style={{ marginTop: espacio.s, color: colores.ambar }}>{cuenta.errorPlan}</T>}
        </Tarjeta>
      )}

      <Tarjeta style={{ padding: 0 }}>
        <Opcion primera icono="historial" titulo="Estadísticas de los picks" a="/historial" />
        <Opcion icono="tarjeta" titulo="Planes y CuotasApp PRO" a="/pro" />
        <Opcion icono="campana" titulo="Notificaciones" a="/alertas" />
        <Opcion icono="escudo" titulo="Privacidad y datos">
          <T>No necesitas cuenta para usar CuotasApp. En tu móvil guarda tu nombre (si lo pones), tus preferencias de alertas, que confirmaste ser mayor de edad y la última copia de los datos, para usarla sin conexión.</T>
          <T>Solo si activas las notificaciones, guardamos en nuestro servidor (Supabase, en la UE) la dirección de avisos de este móvil y tus preferencias de alertas, para saber qué avisarte. No incluye tu nombre ni tu teléfono. Al desactivarlas o borrar tus datos, se borran.</T>
          <T>Si entras con tu email, guardamos en nuestro servidor tu email y tu plan (gratis o PRO), solo para tu cuenta. Puedes salir cuando quieras.</T>
          <T>La app no permite apostar ni enlaza a casas de apuestas.</T>
        </Opcion>
        <Opcion icono="ayuda" titulo="Ayuda y juego responsable">
          <T>Apostar siempre implica riesgo de perder dinero. Pon un límite que puedas permitirte perder y no intentes recuperar pérdidas.</T>
          <T>Si el juego te preocupa a ti o a alguien cercano, busca ayuda.</T>
          <Enlace texto="jugarbien.es · Dirección General de Ordenación del Juego" url="https://www.jugarbien.es" />
        </Opcion>
        <Opcion icono="info" titulo="Sobre CuotasApp">
          <T>Para cada partido, un modelo estadístico calcula lo que se espera de cada equipo (goles, córners, tarjetas, paradas) según cómo juega en casa y fuera y su forma reciente.</T>
          <T>Con eso calcula la probabilidad de cada apuesta y la compara con la mejor cuota de bet365, Winamax y Betway. Un pick es la apuesta en la que el modelo ve más probabilidad de la que paga la casa ("valor"), con cuota entre 1,55 y 1,90.</T>
          <T>Los modelos se han probado con tres temporadas de LaLiga. Ninguno adivina mejor que las casas de apuestas, y el beneficio de los picks todavía no está demostrado: tómalos como información, nunca como algo seguro.</T>
          <T style={{ marginTop: espacio.s, color: colores.texto, fontFamily: fuentes.media }}>Historial verificable</T>
          <T>Cada pick se guarda antes de que empiece su partido, con la hora del servidor y una huella digital (SHA-256) encadenada con el pick anterior. Nadie puede cambiar ni borrar un pick después, tampoco nosotros.</T>
          <Enlace texto="Ver el registro público en GitHub" url="https://github.com/ocj0003/cuotas-descargador/tree/master/registro" />
        </Opcion>
      </Tarjeta>

      <Pressable onPress={borrarTodo} accessibilityRole="button"
        style={({ pressed }) => [{ marginTop: espacio.xl, minHeight: 52, borderRadius: radio.pill, borderWidth: 1.5, borderColor: colores.rojo,
          alignItems: 'center', justifyContent: 'center', paddingHorizontal: espacio.l }, pressed && { opacity: 0.8 }]}>
        <T style={{ color: colores.rojo, fontFamily: fuentes.media, fontSize: 16, textAlign: 'center' }}>
          {borrar === 'no' ? 'Borrar mis datos de este móvil' : borrar === 'confirmar' ? '¿Seguro? Toca otra vez para borrar' : 'Datos borrados'}
        </T>
      </Pressable>
      {borrar === 'confirmar' && (
        <T v="pequeno" style={{ marginTop: espacio.s, textAlign: 'center' }}>Se borran tu nombre, tus alertas, la copia guardada, la sesión de tu cuenta y, si las tenías, las notificaciones. Los picks no se tocan.</T>
      )}

      <T v="pequeno" style={{ marginTop: espacio.l, textAlign: 'center' }}>CuotasApp {Constants.expoConfig?.version ?? ''} · +18</T>
    </Pantalla>
  );
}
