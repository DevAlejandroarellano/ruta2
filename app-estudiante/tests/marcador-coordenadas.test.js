// =========================================================
// PRUEBAS: COORDENADAS DEL MARCADOR DEL AUTOBUS
//
// Correccion del bug de campo 2026-08-09 (bus invisible en
// Android fisico). El nucleo garantiza que el marcador:
//   - solo se dibuja con una coordenada REAL (validacion)
//   - se actualiza con cada evento unidad:ubicacion
//   - conserva la ultima posicion valida ante datos malos
//   - nunca cae a (0,0) ni desaparece por un evento invalido
// =========================================================

import {
  coordenadaValida,
  camionDesdeRest,
  aplicarEvento,
  estadoVisibleUnidad,
  UMBRAL_OBSOLETO_SEGUNDOS,
} from "../src/estado/viaje.estado";


const AHORA = 1_000_000_000_000;


const UNIDAD_BASE = { id: 1, ruta_id: 1 };

const UBIC_OK = {
  unidad: {
    id: 1,
    nombre: "Ruta Azul 01",
    estado: "en_servicio",
    // El backend (PostgreSQL NUMERIC) entrega las coordenadas
    // como STRING: el nucleo debe convertirlas a numero.
    latitud: "24.00296419",
    longitud: "-104.64249783",
    ultima_parada_id: 6,
  },
  viaje: { recorrido_id: 25, estado: "en_ruta", direccion: "ida" },
  conexion: { en_linea: true, segundos_desde_actualizacion: 5 },
};


const camionEnRuta = () =>
  camionDesdeRest(UNIDAD_BASE, UBIC_OK, null, AHORA);


describe("1-5. validacion de coordenadas", () => {

  test("1. ubicacion valida (numeros reales de la ruta)", () => {
    expect(coordenadaValida(24.00296419, -104.64249783)).toBe(true);
  });

  test("2. invalidas: null / undefined / NaN / Infinity / fuera de rango", () => {
    expect(coordenadaValida(null, -104.64)).toBe(false);
    expect(coordenadaValida(24.0, undefined)).toBe(false);
    expect(coordenadaValida(NaN, -104.64)).toBe(false);
    expect(coordenadaValida(24.0, Infinity)).toBe(false);
    expect(coordenadaValida(120, -104.64)).toBe(false);
    expect(coordenadaValida(24.0, -200)).toBe(false);
    // Strings SIN convertir no pasan (la conversion es explicita)
    expect(coordenadaValida("24.0", -104.64)).toBe(false);
  });

  test("3. latitud string del backend se convierte a numero", () => {
    const c = camionEnRuta();
    expect(c.lat).toBe(24.00296419);
    expect(typeof c.lat).toBe("number");
  });

  test("4. longitud string del backend se convierte a numero", () => {
    const c = camionEnRuta();
    expect(c.lng).toBe(-104.64249783);
    expect(typeof c.lng).toBe("number");
  });

  test("5. (0,0) se rechaza: sin marcador, camion conservado", () => {
    expect(coordenadaValida(0, 0)).toBe(false);

    const ubic = {
      ...UBIC_OK,
      unidad: { ...UBIC_OK.unidad, latitud: "0", longitud: "0" },
    };
    const c = camionDesdeRest(UNIDAD_BASE, ubic, null, AHORA);

    expect(c.lat).toBeNull();
    expect(c.lng).toBeNull();
    expect(c.viaje?.estado).toBe("en_ruta");   // el hero sobrevive
  });

});


describe("6-8. eventos unidad:ubicacion", () => {

  const EVENTO = {
    unidadId: 1,
    latitud: "24.00555509",
    longitud: "-104.64433447",
    fuente_gps: "real",
    estado_recorrido: "en_ruta",
    direccion: "ida",
    ultima_parada_id: 6,
    siguiente_parada: { id: 7, nombre: "Oxxo Colegio del Real" },
  };

  test("6. el evento actualiza lat/lng como numeros", () => {
    const [c] = aplicarEvento([camionEnRuta()], "unidad:ubicacion", EVENTO, AHORA);
    expect(c.lat).toBe(24.00555509);
    expect(c.lng).toBe(-104.64433447);
  });

  test("7. dos eventos consecutivos → el estado que consume el marker refleja SIEMPRE la ultima coordenada", () => {
    let lista = aplicarEvento([camionEnRuta()], "unidad:ubicacion", EVENTO, AHORA);
    lista = aplicarEvento(
      lista,
      "unidad:ubicacion",
      { ...EVENTO, latitud: "24.00233450", longitud: "-104.64354105" },
      AHORA + 4000
    );
    expect(lista[0].lat).toBe(24.0023345);
    expect(lista[0].lng).toBe(-104.64354105);
  });

  test("8. evento duplicado es idempotente (mismo estado)", () => {
    const una = aplicarEvento([camionEnRuta()], "unidad:ubicacion", EVENTO, AHORA);
    const dos = aplicarEvento(una, "unidad:ubicacion", EVENTO, AHORA);
    expect(dos[0].lat).toBe(una[0].lat);
    expect(dos[0].lng).toBe(una[0].lng);
    expect(dos[0].ultimaParadaId).toBe(una[0].ultimaParadaId);
  });

});


describe("9-10. reconexion y resync REST", () => {

  test("9-10. tras reconectar, la hidratacion REST reconstruye el camion con la posicion real", () => {
    // El hook llama resincronizar() al reconectar; el nucleo
    // debe producir un camion valido desde el REST.
    const c = camionEnRuta();
    expect(coordenadaValida(c.lat, c.lng)).toBe(true);
    expect(c.enLinea).toBe(true);
  });

  test("10b. si el REST falla para una unidad (ubic null), el camion se conserva sin marcador (no desaparece)", () => {
    const c = camionDesdeRest(UNIDAD_BASE, null, null, AHORA);
    expect(c).toBeTruthy();
    expect(c.lat).toBeNull();
    expect(coordenadaValida(c.lat, c.lng)).toBe(false);
  });

});


describe("11-13. obsolescencia, unidad ajena y recorrido activo", () => {

  test("11. ubicacion obsoleta: se marca desactualizada PERO el marcador conserva la ultima posicion", () => {
    const c = camionEnRuta();
    const despues = AHORA + (UMBRAL_OBSOLETO_SEGUNDOS + 30) * 1000;
    const vista = estadoVisibleUnidad(c, despues);
    expect(vista.obsoleta).toBe(true);
    expect(vista.segundosDesde).toBeGreaterThan(UMBRAL_OBSOLETO_SEGUNDOS);
    // La coordenada NO se borra: el marker permanece (gris)
    expect(coordenadaValida(c.lat, c.lng)).toBe(true);
  });

  test("12. un evento de una unidad AJENA no toca este camion", () => {
    const [c] = aplicarEvento(
      [camionEnRuta()],
      "unidad:ubicacion",
      { unidadId: 99, latitud: "10", longitud: "10", fuente_gps: "real" },
      AHORA
    );
    expect(c.lat).toBe(24.00296419);
    expect(c.lng).toBe(-104.64249783);
  });

  test("13. el estado del recorrido activo viaja con la ubicacion", () => {
    const [c] = aplicarEvento(
      [camionEnRuta()],
      "unidad:ubicacion",
      {
        unidadId: 1,
        latitud: "24.0055",
        longitud: "-104.6443",
        fuente_gps: "real",
        estado_recorrido: "en_ruta",
        direccion: "ida",
      },
      AHORA
    );
    expect(c.viaje?.estado).toBe("en_ruta");
    expect(c.viaje?.direccion).toBe("ida");
  });

});


describe("14-15. reapertura y datos corruptos en vuelo", () => {

  test("14. reapertura de la app = hidratacion desde cero → marcador valido", () => {
    // Mismo camino que la carga inicial: REST → camionDesdeRest
    const c = camionEnRuta();
    expect(coordenadaValida(c.lat, c.lng)).toBe(true);
  });

  test("15. un evento con coordenadas invalidas NO mueve el marcador a 0,0 ni lo borra", () => {
    const [c] = aplicarEvento(
      [camionEnRuta()],
      "unidad:ubicacion",
      { unidadId: 1, latitud: null, longitud: null, fuente_gps: "real" },
      AHORA
    );
    // Conserva la ultima posicion REAL conocida
    expect(c.lat).toBe(24.00296419);
    expect(c.lng).toBe(-104.64249783);
  });

  test("15b. lat valida + lng invalida: NO se mezcla el par (se conserva el anterior completo)", () => {
    const [c] = aplicarEvento(
      [camionEnRuta()],
      "unidad:ubicacion",
      { unidadId: 1, latitud: "24.01", longitud: "no-numero", fuente_gps: "real" },
      AHORA
    );
    expect(c.lat).toBe(24.00296419);
    expect(c.lng).toBe(-104.64249783);
  });

});
