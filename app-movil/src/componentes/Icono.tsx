/** Iconos minimalistas propios (trazo fino), sin depender de librerías de iconos. */
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type NombreIcono = 'inicio' | 'partidos' | 'historial' | 'ajustes' | 'flecha' | 'volver' | 'candado' | 'escudo' | 'reloj' | 'check' | 'cruz' | 'info';

export function Icono({ nombre, color, tam = 22 }: { nombre: NombreIcono; color: string; tam?: number }) {
  const p = { stroke: color, strokeWidth: 1.8, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={tam} height={tam} viewBox="0 0 24 24">
      {nombre === 'inicio' && <Path {...p} d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />}
      {nombre === 'partidos' && (<><Rect {...p} x="4" y="5" width="16" height="15" rx="2.5" /><Path {...p} d="M4 9.5h16M8.5 3v4M15.5 3v4" /></>)}
      {nombre === 'historial' && (<><Path {...p} d="M5 19V11M10 19V7M15 19v-5M20 19V5" /></>)}
      {nombre === 'ajustes' && (<><Circle {...p} cx="12" cy="12" r="3" /><Path {...p} d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" /></>)}
      {nombre === 'flecha' && <Path {...p} d="m9 6 6 6-6 6" />}
      {nombre === 'volver' && <Path {...p} d="m15 6-6 6 6 6" />}
      {nombre === 'candado' && (<><Rect {...p} x="5" y="10.5" width="14" height="9.5" rx="2" /><Path {...p} d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></>)}
      {nombre === 'escudo' && <Path {...p} d="M12 3.5 5 6v5.5c0 4.2 3 7.4 7 9 4-1.6 7-4.8 7-9V6z" />}
      {nombre === 'reloj' && (<><Circle {...p} cx="12" cy="12" r="8" /><Path {...p} d="M12 8v4.5l3 1.8" /></>)}
      {nombre === 'check' && <Path {...p} strokeWidth={2.4} d="m6 12.5 4 4 8-9" />}
      {nombre === 'cruz' && <Path {...p} strokeWidth={2.4} d="m7 7 10 10M17 7 7 17" />}
      {nombre === 'info' && (<><Circle {...p} cx="12" cy="12" r="8.5" /><Path {...p} d="M12 11v5M12 8h.01" /></>)}
    </Svg>
  );
}
