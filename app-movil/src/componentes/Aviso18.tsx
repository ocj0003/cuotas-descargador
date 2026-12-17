/** Aviso de mayoría de edad: se enseña la primera vez y se recuerda en el móvil. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState, type ReactNode } from 'react';
import { Image, View } from 'react-native';

import { colores, espacio } from '../tema';
import { Boton, T } from './Base';

const CLAVE = 'cuotasapp:mayor18';

export function Aviso18({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<'cargando' | 'preguntar' | 'si' | 'no'>('cargando');

  useEffect(() => {
    AsyncStorage.getItem(CLAVE)
      .then((v) => setEstado(v === '1' ? 'si' : 'preguntar'))
      .catch(() => setEstado('preguntar'));
  }, []);

  if (estado === 'si') return <>{children}</>;
  if (estado === 'cargando') return <View style={{ flex: 1, backgroundColor: colores.fondo }} />;

  return (
    <View style={{ flex: 1, backgroundColor: colores.fondo, justifyContent: 'center', padding: espacio.xl }}>
      <View style={{ maxWidth: 460, width: '100%', alignSelf: 'center' }}>
        <Image source={require('../../assets/icon.png')} style={{ width: 72, height: 72, borderRadius: 18 }} accessibilityIgnoresInvertColors />
        <T v="titulo" style={{ marginTop: espacio.xl }}>Solo para mayores de 18 años</T>
        {estado === 'preguntar' ? (
          <>
            <T style={{ marginTop: espacio.m }}>
              CuotaClara muestra análisis estadísticos y cuotas de apuestas deportivas con fines informativos. No permite apostar.
            </T>
            <View style={{ marginTop: espacio.xl, gap: espacio.m }}>
              <Boton texto="Soy mayor de 18 años" alPulsar={() => { setEstado('si'); AsyncStorage.setItem(CLAVE, '1').catch(() => {}); }} />
              <Boton secundario texto="Soy menor de 18" alPulsar={() => setEstado('no')} />
            </View>
          </>
        ) : (
          <T style={{ marginTop: espacio.m }}>
            Esta app no es para ti. Si necesitas ayuda con el juego, en jugarbien.es encontrarás información y recursos.
          </T>
        )}
      </View>
    </View>
  );
}
