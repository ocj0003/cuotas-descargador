/** Entrar con tu email: te llega un código por correo y lo escribes aquí. Sin contraseñas. */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';

import { T } from '../componentes/Base';
import { BotonVolver } from '../componentes/BotonVolver';
import { Icono } from '../componentes/Icono';
import { Pantalla } from '../componentes/Pantalla';
import { useCuenta } from '../datos/CuentaContext';
import { codigoCompleto, emailValido, limpiarCodigo, normalizarEmail } from '../logica/cuenta';
import { colores, espacio, fuentes, radio } from '../tema';

const ESPERA_REENVIO = 60; // segundos antes de poder pedir otro código

function Campo(props: React.ComponentProps<typeof TextInput>) {
  return (
    <TextInput placeholderTextColor={colores.texto3} {...props}
      style={[{ minHeight: 54, borderRadius: radio.m, borderWidth: 1.5, borderColor: colores.borde, backgroundColor: colores.superficie,
        paddingHorizontal: espacio.l, fontFamily: fuentes.media, fontSize: 18, color: colores.texto }, props.style]} />
  );
}

function BotonPrincipal({ texto, activo, ocupado, alPulsar }: { texto: string; activo: boolean; ocupado: boolean; alPulsar: () => void }) {
  return (
    <Pressable onPress={alPulsar} disabled={!activo || ocupado} accessibilityRole="button" accessibilityState={{ disabled: !activo || ocupado, busy: ocupado }}
      style={({ pressed }) => [{ marginTop: espacio.l, minHeight: 54, borderRadius: radio.pill, alignItems: 'center', justifyContent: 'center',
        backgroundColor: activo ? colores.verde : colores.superficie2 }, pressed && { opacity: 0.85 }]}>
      {ocupado ? <ActivityIndicator color="#04140D" /> : (
        <T style={{ fontFamily: fuentes.media, fontSize: 16, color: activo ? '#04140D' : colores.texto3 }}>{texto}</T>
      )}
    </Pressable>
  );
}

export default function Entrar() {
  const { estado, pedir, entrar } = useCuenta();
  const [paso, setPaso] = useState<'email' | 'codigo'>('email');
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [espera, setEspera] = useState(0);

  useEffect(() => {
    if (espera <= 0) return;
    const t = setTimeout(() => setEspera(espera - 1), 1000);
    return () => clearTimeout(t);
  }, [espera]);

  const enviar = async () => {
    if (!emailValido(email)) return setError('Escribe un email válido, por ejemplo nombre@gmail.com');
    setOcupado(true);
    setError(null);
    try {
      await pedir(email);
      setPaso('codigo');
      setCodigo('');
      setEspera(ESPERA_REENVIO);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido enviar el código.');
    } finally {
      setOcupado(false);
    }
  };

  const comprobar = async () => {
    if (!codigoCompleto(codigo)) return;
    setOcupado(true);
    setError(null);
    try {
      await entrar(email, codigo);
      if (router.canGoBack()) router.back();
      else router.replace('/ajustes');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido comprobar el código.');
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Pantalla conRecarga={false}>
      <BotonVolver />
      <View style={{ alignItems: 'center', marginBottom: espacio.xl }}>
        <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: colores.azulSuave, alignItems: 'center', justifyContent: 'center' }}>
          <Icono nombre="correo" color={colores.azul} tam={30} />
        </View>
        <T v="titulo" style={{ marginTop: espacio.m, textAlign: 'center' }}>{paso === 'email' ? 'Entra con tu email' : 'Escribe el código'}</T>
        <T style={{ marginTop: espacio.xs, textAlign: 'center' }}>
          {paso === 'email'
            ? 'Te enviaremos un código para entrar. No hace falta contraseña.'
            : `Te lo hemos enviado a ${normalizarEmail(email)}. Si no lo ves, mira en la carpeta de spam.`}
        </T>
      </View>

      {estado === 'no-disponible' ? (
        <T style={{ textAlign: 'center' }}>Las cuentas no están disponibles en esta versión de la app.</T>
      ) : paso === 'email' ? (
        <>
          <Campo value={email} onChangeText={(t) => { setEmail(t); setError(null); }} placeholder="tu@email.com" autoFocus
            keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress"
            inputMode="email" maxLength={254} returnKeyType="send" onSubmitEditing={enviar} accessibilityLabel="Tu email" />
          <BotonPrincipal texto="Enviarme el código" activo={emailValido(email)} ocupado={ocupado} alPulsar={enviar} />
        </>
      ) : (
        <>
          <Campo value={codigo} onChangeText={(t) => { setCodigo(limpiarCodigo(t)); setError(null); }} placeholder="123456" autoFocus
            keyboardType="number-pad" inputMode="numeric" autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={10}
            returnKeyType="done" onSubmitEditing={comprobar} accessibilityLabel="Código del email"
            style={{ textAlign: 'center', letterSpacing: 6, fontSize: 24 }} />
          <BotonPrincipal texto="Entrar" activo={codigoCompleto(codigo)} ocupado={ocupado} alPulsar={comprobar} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: espacio.l }}>
            <Pressable onPress={() => { setPaso('email'); setError(null); }} accessibilityRole="button" hitSlop={10}>
              <T style={{ color: colores.azul }}>Cambiar email</T>
            </Pressable>
            <Pressable onPress={enviar} disabled={espera > 0 || ocupado} accessibilityRole="button" hitSlop={10}>
              <T style={{ color: espera > 0 ? colores.texto3 : colores.azul }}>{espera > 0 ? `Reenviar en ${espera} s` : 'Reenviar código'}</T>
            </Pressable>
          </View>
        </>
      )}

      {error && (
        <View accessibilityRole="alert" style={{ marginTop: espacio.l, padding: espacio.m, borderRadius: radio.m, backgroundColor: colores.rojoSuave }}>
          <T style={{ color: colores.rojo }}>{error}</T>
        </View>
      )}

      <T v="pequeno" style={{ marginTop: espacio.xl, textAlign: 'center' }}>
        Guardamos tu email en nuestro servidor (Supabase, en la UE) solo para tu cuenta y tu plan. No lo usamos para publicidad.
      </T>
    </Pantalla>
  );
}
