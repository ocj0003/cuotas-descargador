/** Estadísticas de los picks en su propia pantalla (se abre desde Perfil y se vuelve con "Volver"). */
import { useState } from 'react';

import { T } from '../componentes/Base';
import { BotonVolver } from '../componentes/BotonVolver';
import { ligasConPicks, ResumenEstadisticas, SelectorLiga } from '../componentes/Estadisticas';
import { AvisoResponsable, Cargando, ErrorVista } from '../componentes/Estados';
import { AvisoDatos, Pantalla } from '../componentes/Pantalla';
import { useDatos } from '../datos/DatosContext';
import { espacio } from '../tema';

export default function Estadisticas() {
  const { datos, cargando, error, recargar } = useDatos();
  const [ligaElegida, setLiga] = useState('todas');
  if (!datos) return cargando ? <Cargando /> : <ErrorVista mensaje={error ?? ''} reintentar={recargar} />;
  return (
    <Pantalla>
      <BotonVolver />
      <T v="titulo">Estadísticas de los picks</T>
      <T v="pequeno" style={{ marginTop: espacio.xs, marginBottom: espacio.l }}>Cómo van todos los picks publicados, también los fallados.</T>
      <AvisoDatos />
      <SelectorLiga ligas={ligasConPicks(datos)} valor={ligaElegida} alCambiar={setLiga} />
      <ResumenEstadisticas datos={datos} liga={ligasConPicks(datos).includes(ligaElegida) ? ligaElegida : null} />
      <AvisoResponsable />
    </Pantalla>
  );
}
