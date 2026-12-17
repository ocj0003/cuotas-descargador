import { base64UrlABytes, diagnostico, type Entorno } from '../src/datos/avisos';

const base: Entorno = {
  web: true, serviceWorker: true, push: true, notificaciones: true, iphone: true, instalada: true,
  permiso: 'default', configurada: true, suscrito: false,
};

describe('avisos en el móvil', () => {
  test('iPhone abierto desde Safari: hay que añadirla a la pantalla de inicio', () => {
    expect(diagnostico({ ...base, instalada: false })).toBe('instalar');
    expect(diagnostico({ ...base, instalada: false, push: false })).toBe('instalar');
  });
  test('estados normales', () => {
    expect(diagnostico(base)).toBe('apagado');
    expect(diagnostico({ ...base, permiso: 'granted', suscrito: true })).toBe('activo');
    expect(diagnostico({ ...base, permiso: 'granted', suscrito: false })).toBe('apagado');
    expect(diagnostico({ ...base, permiso: 'denied' })).toBe('denegado');
  });
  test('sin soporte o sin configurar', () => {
    expect(diagnostico({ ...base, web: false })).toBe('no-soportado');
    expect(diagnostico({ ...base, iphone: false, push: false })).toBe('no-soportado');
    expect(diagnostico({ ...base, configurada: false })).toBe('sin-configurar');
  });
  test('clave pública en base64url a bytes', () => {
    const b = base64UrlABytes('BGHjDJQ74Xq57ZTQwXGs13Id0CYygBfMd1GfBj0XCe6k6VYVDlc3h1DDDp9jPGg-08bNB6ggOqH1zUN7NMv87Oc');
    expect(b.length).toBe(65);
    expect(b[0]).toBe(4);  // punto sin comprimir de la curva P-256
    expect(Array.from(base64UrlABytes('_-8'))).toEqual([255, 239]);
  });
});
