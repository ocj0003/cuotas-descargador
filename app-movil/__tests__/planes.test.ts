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
