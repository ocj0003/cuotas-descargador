/** Iconos minimalistas propios (trazo fino), sin depender de librerías de iconos. */
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type NombreIcono = 'inicio' | 'partidos' | 'historial' | 'ajustes' | 'flecha' | 'volver' | 'candado' | 'escudo' | 'reloj' | 'check' | 'cruz' | 'info'
  | 'campana' | 'tendencia' | 'trofeo' | 'estrella' | 'usuario' | 'tarjeta' | 'ayuda' | 'correo';

export function Icono({ nombre, color, tam = 22, relleno }: { nombre: NombreIcono; color: string; tam?: number; relleno?: string }) {
  const p = { stroke: color, strokeWidth: 1.8, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  const r = { ...p, fill: relleno ?? 'none' };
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
      {nombre === 'campana' && (<><Path {...r} d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" /><Path {...p} d="M10 20.5a2.2 2.2 0 0 0 4 0" /></>)}
      {nombre === 'tendencia' && (<><Path {...p} d="M3.5 17.5 9 12l3.5 3.5L20 8" /><Path {...p} d="M15 8h5v5" /></>)}
      {nombre === 'trofeo' && (<><Path {...r} d="M8 4h8v5.5a4 4 0 0 1-8 0z" /><Path {...p} d="M8 6H5.5a2.5 2.5 0 0 0 2.6 4M16 6h2.5a2.5 2.5 0 0 1-2.6 4M12 13.5V17M8.5 20h7M9.5 17h5v3h-5z" /></>)}
      {nombre === 'estrella' && <Path {...r} d="m12 3.8 2.5 5.1 5.6.8-4 3.9.9 5.6-5-2.6-5 2.6.9-5.6-4-3.9 5.6-.8z" />}
      {nombre === 'usuario' && (<><Circle {...r} cx="12" cy="8.5" r="3.8" /><Path {...r} d="M4.5 20a7.5 7.5 0 0 1 15 0z" /></>)}
      {nombre === 'tarjeta' && (<><Rect {...p} x="3.5" y="6" width="17" height="12" rx="2" /><Path {...p} d="M3.5 10h17M7 14.5h3" /></>)}
      {nombre === 'ayuda' && (<><Circle {...p} cx="12" cy="12" r="8.5" /><Path {...p} d="M9.6 9.6a2.5 2.5 0 1 1 3.4 2.3c-.6.3-1 .8-1 1.5v.6M12 16.8h.01" /></>)}
      {nombre === 'correo' && (<><Rect {...p} x="3.5" y="5.5" width="17" height="13" rx="2" /><Path {...p} d="m4 7 8 6 8-6" /></>)}
      {nombre === 'info' && (<><Circle {...p} cx="12" cy="12" r="8.5" /><Path {...p} d="M12 11v5M12 8h.01" /></>)}
    </Svg>
  );
}
