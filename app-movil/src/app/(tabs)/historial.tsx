/** Historial de picks y estadísticas: yield, acierto, beneficio. */
import { useState } from 'react';
import { View } from 'react-native';

import { Segmentado, T } from '../../componentes/Base';
import { ligasConPicks, ResumenEstadisticas, SelectorLiga } from '../../componentes/Estadisticas';
import { AvisoResponsable, Cargando, ErrorVista, Vacio } from '../../componentes/Estados';
import { AvisoDatos, Pantalla } from '../../componentes/Pantalla';
import { TarjetaPick } from '../../componentes/Tarjetas';
import { useDatos } from '../../datos/DatosContext';
import { ligaDe } from '../../logica/ligas';
import { filtrarHistorial, type Filtro } from '../../logica/picks';
import { espacio } from '../../tema';

const FILTROS: { clave: Filtro; texto: string }[] = [
  { clave: 'todos', texto: 'Todos' }, { clave: 'ganados', texto: 'Ganados' },
  { clave: 'perdidos', texto: 'Perdidos' }, { clave: 'pendientes', texto: 'Pendientes' },
];

export default function Historial() {
  const { datos, cargando, error, recargar } = useDatos();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [ligaElegida, setLiga] = useState('todas');
  if (!datos) return cargando ? <Cargando /> : <ErrorVista mensaje={error ?? ''} reintentar={recargar} />;

  const ligas = ligasConPicks(datos);
  const liga = ligas.includes(ligaElegida) ? ligaElegida : null;
  const lista = filtrarHistorial(liga ? datos.picks.filter((p) => ligaDe(p) === liga) : datos.picks, filtro);

  return (
    <Pantalla>
      <T v="titulo">Historial</T>
      <T v="pequeno" style={{ marginTop: espacio.xs, marginBottom: espacio.l }}>Todos los picks, también los fallados.</T>
      <AvisoDatos />

      <SelectorLiga ligas={ligas} valor={liga ?? 'todas'} alCambiar={setLiga} />
      <ResumenEstadisticas datos={datos} liga={liga} />

      <View style={{ marginTop: espacio.xl, marginBottom: espacio.l }}>
        <Segmentado opciones={FILTROS} valor={filtro} alCambiar={setFiltro} />
      </View>
      {lista.length ? lista.map((p) => <TarjetaPick key={p.id} pick={p} conEstado />)
        : <Vacio titulo="Nada por aquí" texto="No hay picks con este filtro." />}
      <AvisoResponsable />
    </Pantalla>
  );
}
