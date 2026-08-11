// =========================================================
// PRUEBAS DEL CRONOMETRO DEL CHOFER (fake timers)
// Los 10 casos del requerimiento sobre el nucleo puro +
// la sincronizacion con horaServidor.
// =========================================================

import {
  crearCronometro,
  formatearCuenta,
} from "../src/nucleo/cronometro";

import {
  registrarHoraServidor,
  restanteHasta,
  transcurridoDesde,
} from "../src/servicios/tiempo.servicio";


const T0 = 1_700_000_000_000;

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(T0);
});

afterEach(() => {
  jest.useRealTimers();
});


// Cronometro regresivo anclado a una hora absoluta.
const cronoHasta = (horaFinMs, vistos) =>
  crearCronometro(
    () => horaFinMs - Date.now(),
    (v) => vistos.push(v)
  );


describe("Cronometro del chofer", () => {

  test("1. inicia correctamente con el valor exacto (tick inmediato)", () => {
    const vistos = [];
    const crono = cronoHasta(T0 + 600_000, vistos);   // 10 minutos

    crono.iniciar();

    expect(vistos).toEqual([600_000]);
    expect(formatearCuenta(vistos[0])).toBe("10:00");
    expect(crono.activo()).toBe(true);

    crono.detener();
  });


  test("2. actualiza cada segundo: 10:00 → 09:59 → 09:58", () => {
    const vistos = [];
    const crono = cronoHasta(T0 + 600_000, vistos);

    crono.iniciar();
    jest.advanceTimersByTime(2000);

    expect(vistos.map(formatearCuenta)).toEqual(["10:00", "09:59", "09:58"]);

    crono.detener();
  });


  test("3+4. llega a 00:00, se detiene y nunca es negativo", () => {
    const vistos = [];
    const crono = cronoHasta(T0 + 2_000, vistos);

    crono.iniciar();
    jest.advanceTimersByTime(10_000);

    expect(vistos.at(-1)).toBe(0);
    expect(vistos.every((v) => v >= 0)).toBe(true);
    expect(crono.activo()).toBe(false);
  });


  test("5. no duplica intervalos aunque se inicie varias veces", () => {
    const vistos = [];
    const crono = cronoHasta(T0 + 60_000, vistos);

    crono.iniciar();
    crono.iniciar();
    crono.iniciar();

    vistos.length = 0;
    jest.advanceTimersByTime(4000);

    expect(vistos.length).toBe(4);   // exactamente 1 tick por segundo

    crono.detener();
  });


  test("6. cleanup: detener no deja intervalos vivos", () => {
    const vistos = [];
    const crono = cronoHasta(T0 + 60_000, vistos);

    crono.iniciar();
    crono.detener();

    const total = vistos.length;
    jest.advanceTimersByTime(5000);

    expect(vistos.length).toBe(total);
    expect(crono.activo()).toBe(false);
  });


  test("7. cambio de salida: 10 min → 5 min recalcula de inmediato", () => {
    let horaFin = T0 + 600_000;
    const vistos = [];

    const crono = crearCronometro(
      () => horaFin - Date.now(),
      (v) => vistos.push(v)
    );

    crono.iniciar();
    jest.advanceTimersByTime(3000);
    expect(formatearCuenta(vistos.at(-1))).toBe("09:57");

    // salida:actualizada → nueva hora absoluta (como hace el
    // hook al cambiar horaProgramadaSalida)
    horaFin = Date.now() + 300_000;
    crono.iniciar();

    expect(formatearCuenta(vistos.at(-1))).toBe("05:00");
    jest.advanceTimersByTime(1000);
    expect(formatearCuenta(vistos.at(-1))).toBe("04:59");

    crono.detener();
  });


  test("8. cancelacion: el contador se detiene y no emite mas", () => {
    const vistos = [];
    const crono = cronoHasta(T0 + 300_000, vistos);

    crono.iniciar();
    jest.advanceTimersByTime(2000);

    crono.detener();                     // salida:cancelada → horaIso null

    const total = vistos.length;
    jest.advanceTimersByTime(10_000);

    expect(vistos.length).toBe(total);
    expect(crono.activo()).toBe(false);
  });


  test("9. salir ahora: se detiene antes de llegar a cero", () => {
    const vistos = [];
    const crono = cronoHasta(T0 + 600_000, vistos);

    crono.iniciar();
    jest.advanceTimersByTime(5000);
    expect(vistos.at(-1)).toBe(595_000); // aun quedaban 09:55

    crono.detener();                     // POST /salir confirmado → en_ruta

    expect(crono.activo()).toBe(false);
  });


  test("10. transicion a EN RUTA: el tiempo transcurrido ASCIENDE desde hora_inicio_real", () => {

    registrarHoraServidor(new Date(T0).toISOString());

    const inicioReal = new Date(T0 - 5_000).toISOString();

    expect(transcurridoDesde(inicioReal)).toBe(5_000);

    jest.setSystemTime(T0 + 3_000);
    expect(transcurridoDesde(inicioReal)).toBe(8_000);

    expect(formatearCuenta(transcurridoDesde(inicioReal))).toBe("00:08");

  });


  test("sincronizacion: reloj del telefono desviado, cuenta identica al servidor", () => {

    // Telefono 2 minutos ADELANTADO respecto al servidor
    registrarHoraServidor(new Date(T0 - 120_000).toISOString());

    const salida = new Date(T0 - 120_000 + 600_000).toISOString();

    const vistos = [];
    const crono = crearCronometro(
      () => restanteHasta(salida),
      (v) => vistos.push(formatearCuenta(v))
    );

    crono.iniciar();
    jest.advanceTimersByTime(2000);

    // Reloj local puro daria 08:00; con offset: 10:00 exactos
    expect(vistos).toEqual(["10:00", "09:59", "09:58"]);

    crono.detener();

  });

});
