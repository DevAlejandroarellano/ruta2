// =========================================================
// PRUEBAS DEL CRONOMETRO (correccion del bug del contador)
// Nucleo puro con fake timers: casos 1-9 del requerimiento.
// =========================================================

import {
  crearCronometro,
  formatearCuenta,
} from "../src/nucleo/cronometro";

import {
  registrarHoraServidor,
  restanteHasta,
} from "../src/servicios/tiempo.servicio";


const T0 = 1_700_000_000_000;

let reloj;

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(T0);
});

afterEach(() => {
  jest.useRealTimers();
});


describe("Cronometro (nucleo)", () => {

  test("1+2. aparece e inicia con el valor correcto INMEDIATAMENTE", () => {

    const valores = [];
    const crono = crearCronometro(() => 120_000 - (Date.now() - T0), (v) => valores.push(v));

    crono.iniciar();

    expect(valores).toEqual([120_000]);   // tick inmediato, sin esperar 1 s
    expect(crono.activo()).toBe(true);

    crono.detener();

  });


  test("3. disminuye cada segundo: 02:00 → 01:59 → 01:58 → 01:57", () => {

    const vistos = [];
    const crono = crearCronometro(
      () => 120_000 - (Date.now() - T0),
      (v) => vistos.push(formatearCuenta(v))
    );

    crono.iniciar();
    jest.advanceTimersByTime(3000);

    expect(vistos).toEqual(["02:00", "01:59", "01:58", "01:57"]);

    crono.detener();

  });


  test("4+5. llega a 00:00, se detiene solo y nunca es negativo", () => {

    const vistos = [];
    const crono = crearCronometro(
      () => 3_000 - (Date.now() - T0),
      (v) => vistos.push(v)
    );

    crono.iniciar();
    jest.advanceTimersByTime(10_000);   // mucho mas alla del cero

    expect(vistos.at(-1)).toBe(0);
    expect(vistos.every((v) => v >= 0)).toBe(true);
    expect(crono.activo()).toBe(false); // se detuvo en 00:00

    // No sigue emitiendo despues de detenerse
    const total = vistos.length;
    jest.advanceTimersByTime(5_000);
    expect(vistos.length).toBe(total);

  });


  test("6. cambio de salida: reiniciar recalcula desde la nueva hora", () => {

    let horaFin = T0 + 600_000;          // 10 minutos
    const vistos = [];

    const crono = crearCronometro(
      () => horaFin - Date.now(),
      (v) => vistos.push(v)
    );

    crono.iniciar();
    jest.advanceTimersByTime(2000);
    expect(vistos.at(-1)).toBe(598_000);

    // El chofer cambia 10 → 5 minutos (nueva hora absoluta)
    horaFin = Date.now() + 300_000;
    crono.iniciar();                     // reinicio (como hace el hook al cambiar horaIso)

    expect(vistos.at(-1)).toBe(300_000);

    jest.advanceTimersByTime(1000);
    expect(vistos.at(-1)).toBe(299_000);

    crono.detener();

  });


  test("7+8. cancelacion: detener limpia el intervalo (cleanup)", () => {

    const vistos = [];
    const crono = crearCronometro(() => 60_000, (v) => vistos.push(v));

    crono.iniciar();
    crono.detener();

    expect(crono.activo()).toBe(false);

    const total = vistos.length;
    jest.advanceTimersByTime(5000);
    expect(vistos.length).toBe(total);   // nada despues del cleanup

  });


  test("9. sin timers duplicados: iniciar dos veces mantiene UN intervalo", () => {

    const vistos = [];
    const crono = crearCronometro(
      () => 60_000 - (Date.now() - T0),
      (v) => vistos.push(v)
    );

    crono.iniciar();
    crono.iniciar();
    crono.iniciar();

    vistos.length = 0;
    jest.advanceTimersByTime(3000);

    // 1 tick por segundo exacto (no 3 por segundo)
    expect(vistos.length).toBe(3);

    crono.detener();

  });


  test("integra el offset del servidor (restanteHasta)", () => {

    // Telefono 90 s atrasado respecto al servidor
    registrarHoraServidor(new Date(T0 + 90_000).toISOString());

    const salida = new Date(T0 + 90_000 + 120_000).toISOString();

    const vistos = [];
    const crono = crearCronometro(
      () => restanteHasta(salida),
      (v) => vistos.push(formatearCuenta(v))
    );

    crono.iniciar();
    jest.advanceTimersByTime(2000);

    // Con reloj local puro se veria 03:30; con offset: 02:00 exactos
    expect(vistos).toEqual(["02:00", "01:59", "01:58"]);

    crono.detener();

  });


  test("formatearCuenta: horas, ceros y nunca negativos", () => {
    expect(formatearCuenta(0)).toBe("00:00");
    expect(formatearCuenta(-5000)).toBe("00:00");
    expect(formatearCuenta(59_000)).toBe("00:59");
    expect(formatearCuenta(600_000)).toBe("10:00");
    expect(formatearCuenta(3_661_000)).toBe("1:01:01");
  });

});
