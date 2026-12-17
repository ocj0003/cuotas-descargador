/** CuotasApp PRO: los planes y tu plan actual. Durante el lanzamiento todo es gratis y no se cobra nada. */
import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { T } from '../componentes/Base';
import { BotonVolver } from '../componentes/BotonVolver';
import { Icono } from '../componentes/Icono';
import { Pantalla } from '../componentes/Pantalla';
import { useCuenta } from '../datos/CuentaContext';
import { nombrePlan } from '../logica/cuenta';
import { numero } from '../logica/formato';
import { ahorroAnual, PLANES, precioMensual, VENTAJAS_PRO, type Plan } from '../logica/planes';
import { colores, espacio, fuentes, radio } from '../tema';

function Corona() {
  return (
    <Svg width={150} height={110} viewBox="0 0 150 110" accessibilityLabel="Corona">
      <Circle cx="75" cy="62" r="52" fill={colores.verde} opacity={0.12} />
      <Path d="M28 82 20 34l30 22 25-36 25 36 30-22-8 48z" fill="#E7B53C" stroke="#A97B16" strokeWidth={3} strokeLinejoin="round" />
      <Path d="M28 82h94v12H28z" fill="#D9A22C" stroke="#A97B16" strokeWidth={3} strokeLinejoin="round" />
      <Circle cx="20" cy="32" r="6" fill="#E7B53C" stroke="#A97B16" strokeWidth={2.5} />
      <Circle cx="75" cy="18" r="7" fill="#E7B53C" stroke="#A97B16" strokeWidth={2.5} />
      <Circle cx="130" cy="32" r="6" fill="#E7B53C" stroke="#A97B16" strokeWidth={2.5} />
      <Circle cx="75" cy="66" r="7" fill={colores.verde} />
      <Circle cx="48" cy="70" r="5" fill={colores.verde} />
      <Circle cx="102" cy="70" r="5" fill={colores.verde} />
    </Svg>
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
      <T style={{ fontFamily: fuentes.negrita, fontSize: 24, color: pro ? colores.verde : colores.texto, marginTop: 4 }}>
        {numero(plan.precio, plan.precio ? 2 : 0)} €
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

  return (
    <Pantalla conRecarga={false}>
      <BotonVolver />
      <View style={{ alignItems: 'center' }}>
        <Corona />
        <T v="titulo" style={{ marginTop: espacio.m, textAlign: 'center' }}>CuotasApp PRO</T>
        <T style={{ marginTop: espacio.xs, textAlign: 'center' }}>Lleva tu análisis al siguiente nivel</T>
      </View>

      <View style={{ flexDirection: 'row', gap: espacio.s, marginTop: espacio.xl + 4 }}>
        <TarjetaPlan plan={free} activo={elegido === 'free'} alPulsar={() => setElegido('free')} />
        <TarjetaPlan plan={mensual} activo={elegido === 'mensual'} alPulsar={() => setElegido('mensual')} etiqueta="PRO" />
        <TarjetaPlan plan={anual} activo={elegido === 'anual'} alPulsar={() => setElegido('anual')}
          etiqueta={`PRO · −${ahorroAnual(mensual, anual)} %`} nota={`≈ ${numero(precioMensual(anual), 2)} €/mes`} />
      </View>

      <View style={{ marginTop: espacio.xl, gap: espacio.m }}>
        {VENTAJAS_PRO.map((v) => (
          <View key={v} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: colores.verde, alignItems: 'center', justifyContent: 'center' }}>
              <Icono nombre="check" color="#04140D" tam={16} />
            </View>
            <T style={{ marginLeft: espacio.m, color: colores.texto, fontSize: 16 }}>{v}</T>
          </View>
        ))}
      </View>

      {tienePro ? (
        <View style={{ marginTop: espacio.xl, minHeight: 52, borderRadius: radio.pill, backgroundColor: colores.verdeSuave, borderWidth: 1, borderColor: colores.verde,
          alignItems: 'center', justifyContent: 'center', paddingHorizontal: espacio.l }}>
          <T style={{ fontFamily: fuentes.media, fontSize: 16, color: colores.verde, textAlign: 'center' }}>
            Tienes {nombrePlan(cuenta.plan)}{cuenta.suscripcion?.modo === 'prueba' ? ' (prueba)' : ''}
          </T>
        </View>
      ) : cuenta.estado === 'fuera' ? (
        <Pressable onPress={() => router.push('/entrar')} accessibilityRole="button"
          style={({ pressed }) => [{ marginTop: espacio.xl, minHeight: 52, borderRadius: radio.pill, backgroundColor: colores.verde,
            alignItems: 'center', justifyContent: 'center', paddingHorizontal: espacio.l }, pressed && { opacity: 0.85 }]}>
          <T style={{ fontFamily: fuentes.media, fontSize: 16, color: '#04140D', textAlign: 'center' }}>Entra con tu email para suscribirte</T>
        </Pressable>
      ) : (
        <View accessibilityRole="button" accessibilityState={{ disabled: true }}
          style={{ marginTop: espacio.xl, minHeight: 52, borderRadius: radio.pill, backgroundColor: colores.superficie2, borderWidth: 1, borderColor: colores.borde,
            alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ fontFamily: fuentes.media, fontSize: 16, color: colores.texto2 }}>Suscripciones disponibles próximamente</T>
        </View>
      )}
      <T v="pequeno" style={{ marginTop: espacio.m, textAlign: 'center' }}>
        Durante el lanzamiento tienes todo gratis y no se te cobra nada. Los precios son los previstos y podrían cambiar;
        te avisaremos antes de que haya que pagar.
      </T>
    </Pantalla>
  );
}
