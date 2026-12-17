/** Resumen de estadísticas de los picks (yield, acierto, beneficio) y tabla por mercado. */
import { View } from 'react-native';

import type { Datos } from '../datos/tipos';
import { conSigno, numero, porcentaje } from '../logica/formato';
import { colores, espacio } from '../tema';
import { Seccion, T, Tarjeta } from './Base';

function Dato({ titulo, valor, color }: { titulo: string; valor: string; color?: string }) {
  return (
    <View style={{ width: '50%', paddingVertical: espacio.s }}>
      <T v="pequeno">{titulo}</T>
      <T v="numero" style={{ marginTop: 2, color: color ?? colores.texto, fontSize: 26, lineHeight: 30 }}>{valor}</T>
    </View>
  );
}

export function ResumenEstadisticas({ datos }: { datos: Datos }) {
  const est = datos.estadisticas;
  const terminados = est.aciertos + est.fallos;
  const colorYield = est.yield_pct === null ? colores.texto : est.yield_pct >= 0 ? colores.verde : colores.rojo;
  return (
    <>
      <Tarjeta style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        <Dato titulo="Yield (1 u por pick)" valor={est.yield_pct === null ? '–' : conSigno(est.yield_pct, 1, ' %')} color={colorYield} />
        <Dato titulo="Acierto" valor={porcentaje(est.acierto_pct)} />
        <Dato titulo="Beneficio" valor={terminados ? `${conSigno(est.beneficio_unidades, 2)} u` : '–'} color={terminados ? colorYield : undefined} />
        <Dato titulo="Picks" valor={`${est.picks}`} />
        <T v="pequeno" style={{ width: '100%', marginTop: espacio.s }}>
          {terminados
            ? `${est.aciertos} aciertos · ${est.fallos} fallos · ${est.pendientes} pendientes · cuota media ${numero(est.cuota_media, 2)}`
            : `${est.pendientes} picks pendientes. Las estadísticas aparecen cuando terminan los primeros partidos.`}
        </T>
      </Tarjeta>
      <T v="pequeno" style={{ marginTop: espacio.s }}>
        Yield: lo que se gana o pierde por cada unidad apostada. Con pocos picks puede ser pura suerte.
      </T>

      {datos.porCategoria.length > 0 && terminados > 0 && (
        <Seccion titulo="Por mercado">
          <Tarjeta>
            {datos.porCategoria.map((c) => (
              <View key={c.categoria} style={{ flexDirection: 'row', paddingVertical: 6 }}>
                <T style={{ flex: 1, color: colores.texto }}>{c.categoria}</T>
                <T style={{ width: 70 }}>{c.aciertos}/{c.aciertos + c.fallos}</T>
                <T style={{ width: 80, textAlign: 'right', color: (c.yield_pct ?? 0) >= 0 ? colores.verde : colores.rojo }}>
                  {c.yield_pct === null ? '–' : conSigno(c.yield_pct, 1, ' %')}
                </T>
              </View>
            ))}
          </Tarjeta>
        </Seccion>
      )}
    </>
  );
}
