/** CuotaClara PRO: los planes y tu plan actual. Durante el lanzamiento todo es gratis y no se cobra nada. */
import { useState } from 'react';
import { router } from 'expo-router';
import { Image, Linking, Pressable, View } from 'react-native';

import { T } from '../componentes/Base';
import { BotonVolver } from '../componentes/BotonVolver';
import { Icono } from '../componentes/Icono';
import { Pantalla } from '../componentes/Pantalla';
import { useCuenta } from '../datos/CuentaContext';
import { nombrePlan } from '../logica/cuenta';
import { numero } from '../logica/formato';
import { fecha } from '../logica/formato';
import {
  ahorroAnual, enlacePagoValido, enlacePortalValido, esPrueba, PLANES, precioMensual, urlPago, urlPortal, ventajasDelPlan, type Plan,
} from '../logica/planes';
import { colores, espacio, fuentes, radio } from '../tema';

/** El logo de CuotaClara con un halo verde suave detrás. */
function Logo() {
  return (
    <View style={{ width: 150, height: 130, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', width: 130, height: 130, borderRadius: 65, backgroundColor: colores.verde, opacity: 0.12 }} />
      <Image source={require('../../assets/icon.png')} accessibilityLabel="Logo de CuotaClara"
        style={{ width: 96, height: 96, borderRadius: 22, borderWidth: 1, borderColor: colores.borde }} accessibilityIgnoresInvertColors />
    </View>
  );
}

const PAGOS_REALES = process.env.EXPO_PUBLIC_PAGOS_REALES === '1';
const ENLACES = {
  mensual: process.env.EXPO_PUBLIC_STRIPE_MENSUAL ?? '',
  anual: process.env.EXPO_PUBLIC_STRIPE_ANUAL ?? '',
  portal: process.env.EXPO_PUBLIC_STRIPE_PORTAL ?? '',
};

function BotonGrande({ texto, alPulsar, tipo = 'principal', desactivado }: { texto: string; alPulsar?: () => void; tipo?: 'principal' | 'secundario'; desactivado?: boolean }) {
  const principal = tipo === 'principal' && !desactivado;
  return (
    <Pressable onPress={alPulsar} disabled={desactivado || !alPulsar} accessibilityRole="button" accessibilityState={{ disabled: !!desactivado }}
      style={({ pressed }) => [{ marginTop: espacio.m, minHeight: 52, borderRadius: radio.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: espacio.l,
        backgroundColor: principal ? colores.verde : colores.superficie2, borderWidth: principal ? 0 : 1, borderColor: colores.borde }, pressed && { opacity: 0.85 }]}>
      <T style={{ fontFamily: fuentes.media, fontSize: 16, textAlign: 'center', color: principal ? '#04140D' : desactivado ? colores.texto3 : colores.texto }}>{texto}</T>
    </Pressable>
  );
}

function TarjetaPlan({ plan, activo, alPulsar, etiqueta, nota }: { plan: Plan; activo: boolean; alPulsar: () => void; etiqueta?: string; nota?: string }) {
  const pro = plan.clave !== 'free';
  return (
    <Pressable onPress={alPulsar} accessibilityRole="radio" accessibilityState={{ checked: activo }}
      style={{ flex: 1, minHeight: 118, borderRadius: radio.l, borderWidth: 2, padding: espacio.m, alignItems: 'center', justifyContent: 'center',
        borderColor: activo ? colores.verde : colores.borde, backgroundColor: activo ? 'rgba(35,209,139,0.08)' : colores.superficie }}>
      {etiqueta && (
        <View style={{ position: 'absolute', top: -12, backgroundColor: colores.verde, borderRadius: radio.pill, paddingHorizontal: 10, paddingVertical: 2 }}>
          <T v="pequeno" style={{ color: '#04140D', fontFamily: fuentes.media, fontSize: 11 }}>{etiqueta}</T>
        </View>
      )}
      <T v="subtitulo" style={{ fontSize: 15, color: pro ? colores.verde : colores.texto }}>{plan.nombre}</T>
      <T style={{ fontFamily: fuentes.negrita, fontSize: plan.precio >= 10 ? 20 : 24, color: pro ? colores.verde : colores.texto, marginTop: 4 }}>
        {numero(plan.precio, plan.precio ? 2 : 0)} €
      </T>
      <T v="pequeno">/{plan.periodo}</T>
      {nota && <T v="pequeno" style={{ marginTop: 2, fontSize: 11, textAlign: 'center' }}>{nota}</T>}
    </Pressable>
  );
}

export default function Pro() {
  const [free, mensual, anual] = PLANES;
  const cuenta = useCuenta();
  const [elegido, setElegido] = useState<Plan['clave']>(cuenta.plan === 'free' ? 'mensual' : cuenta.plan);
  const tienePro = cuenta.plan !== 'free';
  const [esperando, setEsperando] = useState(false);
  const [comprobando, setComprobando] = useState(false);
  const email = cuenta.sesion?.usuario.email ?? '';
  const planElegido = elegido === 'anual' ? anual : mensual;
  const enlace = elegido !== 'free' && enlacePagoValido(ENLACES[elegido], PAGOS_REALES) ? ENLACES[elegido] : null;
  const portal = enlacePortalValido(ENLACES.portal, PAGOS_REALES);
  const modoPrueba = [ENLACES.mensual, ENLACES.anual].some((u) => enlacePagoValido(u, PAGOS_REALES) && esPrueba(u));

  const abrir = (url: string) => {
    Linking.openURL(url).catch(() => undefined);
  };
  const comprobar = async () => {
    setComprobando(true);
    await cuenta.actualizar().catch(() => undefined);
    setComprobando(false);
  };

  return (
    <Pantalla conRecarga={false}>
      <BotonVolver />
      <View style={{ alignItems: 'center' }}>
        <Logo />
        <T v="titulo" style={{ marginTop: espacio.m, textAlign: 'center' }}>CuotaClara PRO</T>
        <T style={{ marginTop: espacio.xs, textAlign: 'center' }}>Lleva tu análisis al siguiente nivel</T>
      </View>

      <View style={{ flexDirection: 'row', gap: espacio.s, marginTop: espacio.xl + 4 }}>
        <TarjetaPlan plan={free} activo={elegido === 'free'} alPulsar={() => setElegido('free')} />
        <TarjetaPlan plan={mensual} activo={elegido === 'mensual'} alPulsar={() => setElegido('mensual')} etiqueta="PRO" />
        <TarjetaPlan plan={anual} activo={elegido === 'anual'} alPulsar={() => setElegido('anual')}
          etiqueta={`PRO · −${ahorroAnual(mensual, anual)} %`} nota={`≈ ${numero(precioMensual(anual), 2)} €/mes`} />
      </View>

      <View style={{ marginTop: espacio.xl, gap: espacio.m }}>
        <T v="etiqueta" style={{ color: colores.texto2 }}>{elegido === 'free' ? 'INCLUIDO EN FREE' : elegido === 'anual' ? 'INCLUIDO EN PRO ANUAL' : 'INCLUIDO EN PRO MENSUAL'}</T>
        {ventajasDelPlan(elegido).map((v) => (
          <View key={v.texto} style={{ flexDirection: 'row', alignItems: 'center' }}
            accessible accessibilityLabel={`${v.incluido ? 'Incluido' : 'No incluido'}: ${v.texto}`}>
            <View style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
              backgroundColor: v.incluido ? colores.verde : colores.superficie2, borderWidth: v.incluido ? 0 : 1, borderColor: colores.borde }}>
              <Icono nombre={v.incluido ? 'check' : 'cruz'} color={v.incluido ? '#04140D' : colores.texto3} tam={14} />
            </View>
            <T style={{ flex: 1, marginLeft: espacio.m, fontSize: 16, color: v.incluido ? colores.texto : colores.texto3,
              textDecorationLine: v.incluido ? 'none' : 'line-through' }}>{v.texto}</T>
          </View>
        ))}
      </View>

      {modoPrueba && (
        <View style={{ marginTop: espacio.xl, padding: espacio.m, borderRadius: radio.m, backgroundColor: colores.ambarSuave, borderWidth: 1, borderColor: colores.ambar }}>
          <T style={{ color: colores.ambar, fontFamily: fuentes.media }}>MODO PRUEBA · no se cobra dinero</T>
          <T style={{ marginTop: 4, color: colores.texto2 }}>Para probar, paga con la tarjeta 4242 4242 4242 4242, cualquier fecha futura y cualquier CVC.</T>
        </View>
      )}

      <View style={{ marginTop: modoPrueba ? espacio.s : espacio.xl }}>
        {tienePro ? (
          <>
            <View style={{ minHeight: 52, borderRadius: radio.pill, backgroundColor: colores.verdeSuave, borderWidth: 1, borderColor: colores.verde,
              alignItems: 'center', justifyContent: 'center', paddingHorizontal: espacio.l, marginTop: espacio.m }}>
              <T style={{ fontFamily: fuentes.media, fontSize: 16, color: colores.verde, textAlign: 'center' }}>
                Tienes {nombrePlan(cuenta.plan)}{cuenta.suscripcion?.modo === 'prueba' ? ' (prueba)' : ''}
              </T>
            </View>
            {cuenta.suscripcion?.hasta && (
              <T v="pequeno" style={{ marginTop: espacio.s, textAlign: 'center' }}>
                {cuenta.suscripcion.estado === 'cancelada' ? 'Cancelada: tienes PRO hasta el ' : 'Se renueva el '}{fecha(cuenta.suscripcion.hasta)}
              </T>
            )}
            {portal && <BotonGrande tipo="secundario" texto="Gestionar o cancelar la suscripción" alPulsar={() => abrir(urlPortal(ENLACES.portal, email))} />}
          </>
        ) : cuenta.estado === 'fuera' ? (
          <BotonGrande texto="Entra con tu email para suscribirte" alPulsar={() => router.push('/entrar')} />
        ) : elegido === 'free' ? (
          <BotonGrande desactivado texto="Ya tienes el plan gratis" />
        ) : enlace && cuenta.sesion ? (
          <>
            <BotonGrande texto={`Suscribirme · ${numero(planElegido.precio, 2)} €/${planElegido.periodo}`}
              alPulsar={() => { setEsperando(true); abrir(urlPago(enlace, cuenta.sesion!.usuario.id, email)); }} />
            {esperando && (
              <>
                <BotonGrande tipo="secundario" texto={comprobando ? 'Comprobando…' : 'Ya he pagado · comprobar'} desactivado={comprobando} alPulsar={comprobar} />
                <T v="pequeno" style={{ marginTop: espacio.s, textAlign: 'center' }}>
                  Al terminar el pago, vuelve a la app. Tu plan PRO aparece en unos segundos.
                </T>
              </>
            )}
          </>
        ) : (
          <BotonGrande desactivado texto="Suscripciones disponibles próximamente" />
        )}
        {cuenta.errorPlan && <T v="pequeno" style={{ marginTop: espacio.s, textAlign: 'center', color: colores.ambar }}>{cuenta.errorPlan}</T>}
      </View>

      <T v="pequeno" style={{ marginTop: espacio.l, textAlign: 'center' }}>
        {modoPrueba
          ? 'Durante el lanzamiento tienes todo gratis. Los pagos están en modo prueba: no se cobra dinero real.'
          : 'Durante el lanzamiento tienes todo gratis y no se te cobra nada. Los precios son los previstos y podrían cambiar; te avisaremos antes de que haya que pagar.'}
        {' '}La suscripción se renueva sola y puedes cancelarla cuando quieras.
      </T>
    </Pantalla>
  );
}
