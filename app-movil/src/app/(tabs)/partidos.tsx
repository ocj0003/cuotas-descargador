/** Partidos de LaLiga con las mejores cuotas, agrupados por día. */
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import { Segmentado, T } from '../../componentes/Base';
import { Icono } from '../../componentes/Icono';
import { AvisoResponsable, Cargando, ErrorVista, Vacio } from '../../componentes/Estados';
import { AvisoDatos, Pantalla } from '../../componentes/Pantalla';
import { TarjetaPartido } from '../../componentes/Tarjetas';
import { useDatos } from '../../datos/DatosContext';
import { diaMadrid, tituloDia } from '../../logica/formato';
import { movimientoDePartido } from '../../logica/movimientos';
import { pickDePartido, proximosPartidos } from '../../logica/picks';
import { colores, espacio } from '../../tema';

export default function Partidos() {
  const { datos, cargando, error, recargar } = useDatos();
  const [dia, setDia] = useState('todos');
  const partidos = useMemo(() => (datos ? proximosPartidos(datos.partidos, new Date()) : []), [datos]);
  const dias = useMemo(() => [...new Set(partidos.map((p) => diaMadrid(p.fecha)))], [partidos]);
  if (!datos) return cargando ? <Cargando /> : <ErrorVista mensaje={error ?? ''} reintentar={recargar} />;

  const visibles = dia === 'todos' ? partidos : partidos.filter((p) => diaMadrid(p.fecha) === dia);
  const grupos = [...new Set(visibles.map((p) => diaMadrid(p.fecha)))];
  const opciones = [{ clave: 'todos', texto: 'Todos' }, ...dias.map((d) => {
    const t = tituloDia(`${d}T12:00:00Z`);
    return { clave: d, texto: t.split(' ').slice(0, 2).join(' ') };
  })];

  return (
    <Pantalla>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T v="titulo">Partidos</T>
        {!!datos.analisis?.equipos.length && (
          <Pressable onPress={() => router.push('/comparar')} accessibilityRole="button" hitSlop={10}
            style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
            <T v="pequeno" style={{ color: colores.azul }}>Comparar equipos</T>
            <Icono nombre="flecha" color={colores.azul} tam={16} />
          </Pressable>
        )}
      </View>
      <T v="pequeno" style={{ marginTop: espacio.xs, marginBottom: espacio.l }}>LaLiga · mejor cuota entre bet365, Winamax y Betway</T>
      <AvisoDatos />
      <Segmentado opciones={opciones} valor={dia} alCambiar={setDia} />
      {grupos.length === 0 && <Vacio titulo="Sin partidos" texto="No hay partidos con cuotas publicadas ahora mismo." />}
      {grupos.map((g) => (
        <View key={g} style={{ marginTop: espacio.xl }}>
          <T v="etiqueta" style={{ marginBottom: espacio.m }}>{tituloDia(`${g}T12:00:00Z`).toUpperCase()}</T>
          {visibles.filter((p) => diaMadrid(p.fecha) === g).map((p) => (
            <TarjetaPartido key={`${p.fecha}${p.local}`} partido={p} tienePick={!!pickDePartido(p, datos.picks)}
              movimiento={movimientoDePartido(datos.analisis, p)} />
          ))}
        </View>
      ))}
      <AvisoResponsable />
    </Pantalla>
  );
}
