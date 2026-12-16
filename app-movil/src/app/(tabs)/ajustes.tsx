/** Ajustes e información: cómo funciona, historial verificable, juego responsable y privacidad. */
import Constants from 'expo-constants';
import { useState, type ReactNode } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { T, Tarjeta } from '../../componentes/Base';
import { Icono, type NombreIcono } from '../../componentes/Icono';
import { Pantalla } from '../../componentes/Pantalla';
import { colores, espacio } from '../../tema';

function Apartado({ icono, titulo, children }: { icono: NombreIcono; titulo: string; children: ReactNode }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <Tarjeta style={{ marginBottom: espacio.m, padding: 0 }}>
      <Pressable onPress={() => setAbierto(!abierto)} accessibilityRole="button" accessibilityState={{ expanded: abierto }}
        style={{ flexDirection: 'row', alignItems: 'center', padding: espacio.l, minHeight: 56 }}>
        <Icono nombre={icono} color={colores.azul} />
        <T v="subtitulo" style={{ marginLeft: espacio.m, flex: 1, fontSize: 16 }}>{titulo}</T>
        <View style={{ transform: [{ rotate: abierto ? '90deg' : '0deg' }] }}><Icono nombre="flecha" color={colores.texto3} tam={18} /></View>
      </Pressable>
      {abierto && <View style={{ paddingHorizontal: espacio.l, paddingBottom: espacio.l, gap: espacio.s }}>{children}</View>}
    </Tarjeta>
  );
}

function Enlace({ texto, url }: { texto: string; url: string }) {
  return (
    <Pressable onPress={() => Linking.openURL(url)} accessibilityRole="link" hitSlop={8}>
      <T style={{ color: colores.azul }}>{texto}</T>
    </Pressable>
  );
}

export default function Ajustes() {
  return (
    <Pantalla conRecarga={false}>
      <T v="titulo" style={{ marginBottom: espacio.xl }}>Ajustes</T>

      <Apartado icono="info" titulo="Cómo funciona CuotasApp">
        <T>Para cada partido, un modelo estadístico calcula lo que se espera de cada equipo (goles, córners, tarjetas, paradas) según cómo juega en casa y fuera y su forma reciente.</T>
        <T>Con eso calcula la probabilidad de cada apuesta y la compara con la mejor cuota de bet365, Winamax y Betway. Un pick es la apuesta en la que el modelo ve más probabilidad de la que paga la casa ("valor"), con cuota entre 1,55 y 1,90.</T>
        <T>Los modelos se han probado con tres temporadas de LaLiga. Ninguno adivina mejor que las casas de apuestas, y el beneficio de los picks todavía no está demostrado: tómalos como información, nunca como algo seguro.</T>
      </Apartado>

      <Apartado icono="candado" titulo="Historial verificable">
        <T>Cada pick se guarda antes de que empiece su partido, con la hora del servidor y una huella digital (SHA-256) encadenada con el pick anterior.</T>
        <T>Nadie puede cambiar ni borrar un pick después, tampoco nosotros. Si alguien lo intentara, la cadena de huellas dejaría de cuadrar.</T>
        <Enlace texto="Ver el registro público en GitHub" url="https://github.com/ocj0003/cuotas-descargador/tree/master/registro" />
      </Apartado>

      <Apartado icono="escudo" titulo="Juego responsable">
        <T>Apostar siempre implica riesgo de perder dinero. Pon un límite que puedas permitirte perder y no intentes recuperar pérdidas.</T>
        <T>Si el juego te preocupa a ti o a alguien cercano, busca ayuda.</T>
        <Enlace texto="jugarbien.es · Dirección General de Ordenación del Juego" url="https://www.jugarbien.es" />
      </Apartado>

      <Apartado icono="escudo" titulo="Privacidad">
        <T>CuotasApp no te pide cuenta ni recoge datos personales. En tu móvil solo guarda que confirmaste ser mayor de edad y la última copia de los datos, para usarla sin conexión.</T>
        <T>La app no permite apostar ni enlaza a casas de apuestas.</T>
      </Apartado>

      <T v="pequeno" style={{ marginTop: espacio.l, textAlign: 'center' }}>CuotasApp {Constants.expoConfig?.version ?? ''} · +18</T>
    </Pantalla>
  );
}
