import { Inter_400Regular, Inter_600SemiBold, Inter_800ExtraBold, useFonts } from '@expo-google-fonts/inter';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { Aviso18 } from '../componentes/Aviso18';
import { CuentaProvider } from '../datos/CuentaContext';
import { DatosProvider } from '../datos/DatosContext';
import { colores } from '../tema';

// La pantalla de carga (logo) se queda hasta que estén las fuentes
SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 400, fade: true });

export default function Raiz() {
  const [fuentesListas, errorFuentes] = useFonts({ Inter_400Regular, Inter_600SemiBold, Inter_800ExtraBold });

  useEffect(() => {
    if (fuentesListas || errorFuentes) SplashScreen.hide();
  }, [fuentesListas, errorFuentes]);

  if (!fuentesListas && !errorFuentes) return null;

  return (
    <DatosProvider>
      <CuentaProvider>
        <StatusBar style="light" />
        <Aviso18>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colores.fondo } }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="pick/[id]" />
            <Stack.Screen name="partido/[id]" />
            <Stack.Screen name="comparar" />
            <Stack.Screen name="pro" />
            <Stack.Screen name="entrar" />
            <Stack.Screen name="estadisticas" />
          </Stack>
        </Aviso18>
      </CuentaProvider>
    </DatosProvider>
  );
}
