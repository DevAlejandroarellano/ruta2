// =========================================================
// PRUEBAS: SINCRONIZACION DE RELOJ (casos 5 y 6)
//
// El cronometro NUNCA depende del reloj local: usa el offset
// calculado con la horaServidor del backend. Aqui se simula un
// telefono con el reloj desfasado y se verifica que la cuenta
// regresiva coincide con la del servidor (la misma que ve el
// chofer).
// =========================================================

import {
  registrarHoraServidor,
  ahoraServidor,
  restanteHasta,
  transcurridoDesde,
} from "../src/servicios/tiempo.servicio";


const T0_LOCAL = 1_700_000_000_000;

let espia;

beforeEach(() => {
  espia = jest.spyOn(Date, "now").mockReturnValue(T0_LOCAL);
});

afterEach(() => {
  espia.mockRestore();
});


test("5+6. el offset corrige un reloj local desfasado", () => {

  // El telefono esta 90 segundos ATRASADO respecto al servidor
  const horaServidorIso = new Date(T0_LOCAL + 90_000).toISOString();

  registrarHoraServidor(horaServidorIso);

  // La hora oficial de la app es la del SERVIDOR
  expect(ahoraServidor()).toBe(T0_LOCAL + 90_000);

  // Salida programada a 10 minutos del servidor:
  const salida = new Date(T0_LOCAL + 90_000 + 10 * 60_000).toISOString();

  // Con reloj local puro se verian 11:30 (incorrecto);
  // con offset se ven exactamente 10:00 (lo mismo que el chofer).
  expect(restanteHasta(salida)).toBe(10 * 60_000);

});


test("el contador nunca es negativo despues de la hora", () => {

  registrarHoraServidor(new Date(T0_LOCAL).toISOString());

  const pasada = new Date(T0_LOCAL - 5_000).toISOString();

  expect(restanteHasta(pasada)).toBe(0);

});


test("transcurridoDesde usa la hora corregida", () => {

  registrarHoraServidor(new Date(T0_LOCAL + 30_000).toISOString());

  const inicio = new Date(T0_LOCAL).toISOString();

  expect(transcurridoDesde(inicio)).toBe(30_000);

});


test("horaServidor invalida o ausente no rompe el offset", () => {

  registrarHoraServidor(new Date(T0_LOCAL + 10_000).toISOString());

  registrarHoraServidor(undefined);
  registrarHoraServidor("no-es-fecha");

  expect(ahoraServidor()).toBe(T0_LOCAL + 10_000);

});
