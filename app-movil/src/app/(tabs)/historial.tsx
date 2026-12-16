/** Historial de picks (inalterable) y estadísticas: yield, acierto, beneficio. */
import { useState } from 'react';
import { View } from 'react-native';

import { Segmentado, Seccion, T, Tarjeta } from '../../componentes/Base';
import { AvisoResponsable, Cargando, ErrorVista, Vacio } from '../../componentes/Estados';
import { AvisoDatos, Pantalla } from '../../componentes/Pantalla';
import { TarjetaPick } from '../../componentes/Tarjetas';
import { useDatos } from '../../datos/DatosContext';
import { conSigno, numero, porcentaje } from '../../logica/formato';
import { filtrarHistorial, type Filtro } from '../../logica/picks';
import { colores, espacio } from '../../tema';

const FILTROS: { clave: Filtro; texto: string }[] = [
  { clave: 'todos', texto: 'Todos' }, { clave: 'ganados', texto: 'Ganados' },
  { clave: 'perdidos', texto: 'Perdidos' }, { clave: 'pendientes', texto: 'Pendientes' },
];

function Dato({ titulo, valor, color }: { titulo: string; valor: string; color?: string }) {
  return (
    <View style={{ width: '50%', paddingVertical: espacio.s }}>
      <T v="pequeno">{titulo}</T>
      <T v="numero" style={{ marginTop: 2, color: color ?? colores.texto, fontSize: 26, lineHeight: 30 }}>{valor}</T>
    </View>
  );
}

export default function Historial() {
  const { datos, cargando, error, recargar } = useDatos();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  if (!datos) return cargando ? <Cargando /> : <ErrorVista mensaje={error ?? ''} reintentar={recargar} />;

  const est = datos.estadisticas;
  const terminados = est.aciertos + est.fallos;
  const colorYield = est.yield_pct === null ? colores.texto : est.yield_pct >= 0 ? colores.verde : colores.rojo;
  const lista = filtrarHistorial(datos.picks, filtro);

  return (
    <Pantalla>
      <T v="titulo">Historial</T>
      <T v="pequeno" style={{ marginTop: espacio.xs, marginBottom: espacio.l }}>Todos los picks, también los fallados. Ninguno se puede borrar ni cambiar.</T>
      <AvisoDatos />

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

      <View style={{ marginTop: espacio.xl, marginBottom: espacio.l }}>
        <Segmentado opciones={FILTROS} valor={filtro} alCambiar={setFiltro} />
      </View>
      {lista.length ? lista.map((p) => <TarjetaPick key={p.id} pick={p} conEstado />)
        : <Vacio titulo="Nada por aquí" texto="No hay picks con este filtro." />}
      <AvisoResponsable />
    </Pantalla>
  );
}
