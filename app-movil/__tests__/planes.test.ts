import { ahorroAnual, PLANES, precioMensual } from '../src/logica/planes';

test('precios de los planes', () => {
  const [free, mensual, anual] = PLANES;
  expect(free.precio).toBe(0);
  expect(mensual.precio).toBe(9.99);
  expect(anual.precio).toBe(89.99);
  expect(precioMensual(anual)).toBe(7.5);
  expect(precioMensual(mensual)).toBe(9.99);
  expect(ahorroAnual(mensual, anual)).toBe(25); // 89,99 frente a 119,88
});

import { enlacePagoValido, enlacePortalValido, esPrueba, urlPago, urlPortal } from '../src/logica/planes';

test('solo enlaces de Stripe, y de prueba mientras no haya pagos reales', () => {
  expect(enlacePagoValido('https://buy.stripe.com/test_abc123XYZ', false)).toBe(true);
  expect(enlacePagoValido('https://buy.stripe.com/abc123XYZ', false)).toBe(false);
  expect(enlacePagoValido('https://buy.stripe.com/abc123XYZ', true)).toBe(true);
  expect(enlacePagoValido('https://buy.stripe.com.malo.com/test_abc123', false)).toBe(false);
  expect(enlacePagoValido('http://buy.stripe.com/test_abc123', false)).toBe(false);
  expect(enlacePagoValido('', false)).toBe(false);
  expect(enlacePortalValido('https://billing.stripe.com/p/login/test_abc123', false)).toBe(true);
  expect(enlacePortalValido('https://billing.stripe.com/p/login/abc123', false)).toBe(false);
  expect(esPrueba('https://buy.stripe.com/test_abc123')).toBe(true);
  expect(esPrueba('https://buy.stripe.com/abc123')).toBe(false);
});

test('el enlace de pago lleva quién paga', () => {
  expect(urlPago('https://buy.stripe.com/test_abc123', '11111111-2222-3333-4444-555555555555', 'o+x@gmail.com'))
    .toBe('https://buy.stripe.com/test_abc123?client_reference_id=11111111-2222-3333-4444-555555555555&prefilled_email=o%2Bx%40gmail.com');
  expect(urlPortal('https://billing.stripe.com/p/login/test_abc123', 'a@b.com')).toBe('https://billing.stripe.com/p/login/test_abc123?prefilled_email=a%40b.com');
});

import { ventajasDelPlan } from '../src/logica/planes';

test('cada plan enseña lo suyo', () => {
  const free = ventajasDelPlan('free');
  const mensual = ventajasDelPlan('mensual');
  const anual = ventajasDelPlan('anual');
  expect(free.some((v) => !v.incluido)).toBe(true);               // Free tiene cosas que no incluye
  expect(mensual.every((v) => v.incluido)).toBe(true);            // PRO lo incluye todo
  expect(anual.every((v) => v.incluido)).toBe(true);
  expect(free.map((v) => v.texto)).not.toEqual(mensual.map((v) => v.texto));
  expect(mensual.map((v) => v.texto)).not.toEqual(anual.map((v) => v.texto));
  expect(anual.some((v) => v.texto === 'Ahorras 29,89 € al año (−25 %)')).toBe(true); // 119,88 − 89,99
  // lo que Free no tiene, PRO sí
  for (const v of free.filter((x) => !x.incluido)) expect(mensual.some((m) => m.texto === v.texto)).toBe(true);
});
