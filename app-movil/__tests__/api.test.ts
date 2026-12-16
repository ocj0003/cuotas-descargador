import { cargarDatos, normalizarEstadisticas, normalizarPick, supabase, URL_CUOTAS } from '../src/datos/api';

const CONFIG = { supabaseUrl: 'https://abc.supabase.co/', clavePublica: 'sb_publishable_xyz' };

function respuesta(cuerpo: unknown, status = 200) {
  return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(cuerpo) } as Response);
}

afterEach(() => jest.restoreAllMocks());

test('Supabase: URL correcta y la clave pública solo en "apikey"', async () => {
  const f = jest.spyOn(globalThis, 'fetch').mockImplementation(() => respuesta([]));
  await supabase(CONFIG, 'historial?select=*');
  const [url, opciones] = f.mock.calls[0] as [string, RequestInit];
  expect(url).toBe('https://abc.supabase.co/rest/v1/historial?select=*');
  const cab = opciones.headers as Record<string, string>;
  expect(cab.apikey).toBe('sb_publishable_xyz');
  expect(cab.Authorization).toBeUndefined();
});

test('los números que llegan como texto se convierten', () => {
  const p = normalizarPick({ id: 1, cuota: '1.571', probabilidad: '70.8', valor: '11.2', beneficio: null, goles_local: '2' });
  expect(p.cuota).toBe(1.571);
  expect(p.goles_local).toBe(2);
  expect(p.beneficio).toBeNull();
  expect(normalizarEstadisticas(undefined).picks).toBe(0);
  expect(normalizarEstadisticas({ picks: '3', yield_pct: null }).yield_pct).toBeNull();
});

test('carga todo junto: Supabase y cuotas.json', async () => {
  jest.spyOn(globalThis, 'fetch').mockImplementation((u: unknown) => {
    const url = String(u);
    if (url.startsWith(URL_CUOTAS)) return respuesta({ actualizado: '2026-12-16T15:39:54Z', partidos: [{ local: 'A' }] });
    if (url.includes('/historial')) return respuesta([{ id: 1, cuota: 1.6, probabilidad: 70, valor: 5, estado: 'pendiente' }]);
    if (url.includes('/estadisticas?')) return respuesta([{ picks: 1, pendientes: 1 }]);
    return respuesta([]);
  });
  const d = await cargarDatos(CONFIG);
  expect(d.picks).toHaveLength(1);
  expect(d.estadisticas.pendientes).toBe(1);
  expect(d.partidos).toHaveLength(1);
  expect(d.demo).toBe(false);
});

test('errores claros sin conexión o si el servidor falla', async () => {
  jest.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.reject(new Error('red')));
  await expect(cargarDatos(CONFIG)).rejects.toThrow('Sin conexión');
  jest.restoreAllMocks();
  jest.spyOn(globalThis, 'fetch').mockImplementation(() => respuesta({}, 401));
  await expect(cargarDatos(CONFIG)).rejects.toThrow('401');
});
