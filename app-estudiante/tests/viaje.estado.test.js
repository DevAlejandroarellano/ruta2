// =========================================================
// PRUEBAS DEL NUCLEO DE ESTADO DEL ESTUDIANTE (Fase 5)
//
// La logica de negocio de la UI vive en src/estado/viaje.estado
// (funciones puras) precisamente para poder probarla aqui sin
// renderizar React Native.
// =========================================================

import {
  camionDesdeRest,
  aplicarEvento,
  estadoVisibleUnidad,
  paradasAlcanzadas,
  paradasEnOrdenDeViaje,
  intervaloPolling,
  normalizarViaje,
  nivelGps,
  UMBRAL_OBSOLETO_SEGUNDOS,
} from "../src/estado/viaje.estado";


// ---------------------------------------------------------
// FIXTURES (reflejan el seed real de la BD: 11 paradas,
// UTD orden 10 y UPD orden 11 — SON PARADAS DISTINTAS)
// ---------------------------------------------------------

const PARADAS = [
  { id: 1, nombre: "McDonalds Barrilito", orden: 1, latitud: 24.03274505, longitud: -104.64011606 },
  { id: 2, nombre: "Parque Nazas", orden: 2, latitud: 24.02639983, longitud: -104.6460142 },
  { id: 3, nombre: "Chedraui Nazas", orden: 3, latitud: 24.02045207, longitud: -104.64560542 },
  { id: 4, nombre: "Gasolinera Pemex", orden: 4, latitud: 24.01606488, longitud: -104.64534469 },
  { id: 5, nombre: "Oxxo Nazas", orden: 5, latitud: 24.01351828, longitud: -104.64498042 },
  { id: 6, nombre: "Maquila Carhartt", orden: 6, latitud: 24.00555509, longitud: -104.64433447 },
  { id: 7, nombre: "Oxxo Colegio del Real", orden: 7, latitud: 24.0023345, longitud: -104.64354105 },
  { id: 8, nombre: "Colegio Rex", orden: 8, latitud: 23.99959509, longitud: -104.64000482 },
  { id: 9, nombre: "Oxxo Mezquital", orden: 9, latitud: 23.99636391, longitud: -104.6384874 },
  { id: 10, nombre: "Universidad Tecnologica de Durango", orden: 10, latitud: 23.99027812, longitud: -104.61764833 },
  { id: 11, nombre: "Universidad Pedagogica de Durango", orden: 11, latitud: 23.99104773, longitud: -104.61970896 },
];

const MCD = PARADAS[0];
const UTD = PARADAS[9];
const UPD = PARADAS[10];

const AHORA = 1_000_000_000_000;


const UBIC_REST = {
  horaServidor: "2026-08-08T12:00:00.000Z",
  espera: null,
  incidente: null,
  viaje: {
    recorrido_id: 50,
    estado: "esperando_salida",
    direccion: "ida",
    origen: { id: MCD.id, nombre: MCD.nombre },
    destino: { id: UPD.id, nombre: UPD.nombre },
    hora_programada_salida: "2026-08-08T12:10:00.000Z",
    segundos_para_salida: 600,
    hora_inicio_real: null,
    hora_llegada_destino: null,
  },
  unidad: {
    id: 1, nombre: "Ruta Azul 01", estado: "en_servicio",
    latitud: "24.03274505", longitud: "-104.64011606",
    ultima_parada_id: 1,
  },
  ruta: { id: 1, nombre: "Ruta Azul", color: "#378ADD" },
  conexion: { en_linea: true, gps_reciente: true, segundos_desde_actualizacion: 5 },
};


function camionBase(){
  return camionDesdeRest(
    { id: 1, ruta_id: 1 },
    UBIC_REST,
    null,
    AHORA
  );
}

const evento = (camiones, nombre, datos, ahora = AHORA) =>
  aplicarEvento(camiones, nombre, { unidadId: 1, ...datos }, ahora);



describe("1. Estado inicial por REST (nunca se espera un evento)", () => {

  test("construye el camion con viaje, posicion y conexion", () => {

    const c = camionBase();

    expect(c.id).toBe(1);
    expect(c.viaje.estado).toBe("esperando_salida");
    expect(c.viaje.direccion).toBe("ida");
    expect(c.viaje.origen.id).toBe(MCD.id);
    expect(c.viaje.destino.id).toBe(UPD.id);
    expect(c.enLinea).toBe(true);
    expect(c.lat).toBeCloseTo(24.03274505);

    // 22. UTD ≠ UPD: el destino de la IDA es UPD, no UTD
    expect(c.viaje.destino.id).not.toBe(UTD.id);

  });

});


describe("2-4. Salida programada / actualizada / cancelada", () => {

  test("salida:programada reemplaza el viaje", () => {

    const [c] = evento([{ ...camionBase(), viaje: null }], "salida:programada", {
      recorrido: {
        recorridoId: 51, estado: "esperando_salida", direccion: "ida",
        origen: { id: MCD.id, nombre: MCD.nombre },
        destino: { id: UPD.id, nombre: UPD.nombre },
        horaProgramadaSalida: "2026-08-08T12:15:00.000Z",
      },
    });

    expect(c.viaje.recorridoId).toBe(51);
    expect(c.viaje.horaProgramadaSalida).toBe("2026-08-08T12:15:00.000Z");
    expect(estadoVisibleUnidad(c, AHORA).clave).toBe("esperando_salida");

  });


  test("salida:actualizada cambia la hora en el MISMO recorrido", () => {

    let camiones = [camionBase()];

    camiones = evento(camiones, "salida:actualizada", {
      recorrido: {
        recorridoId: 50, estado: "esperando_salida", direccion: "ida",
        origen: { id: MCD.id, nombre: MCD.nombre },
        destino: { id: UPD.id, nombre: UPD.nombre },
        horaProgramadaSalida: "2026-08-08T12:20:00.000Z",
      },
    });

    expect(camiones[0].viaje.recorridoId).toBe(50);
    expect(camiones[0].viaje.horaProgramadaSalida).toBe("2026-08-08T12:20:00.000Z");

  });


  test("salida:cancelada abandona el contador y lo dice claramente", () => {

    const [c] = evento([camionBase()], "salida:cancelada", {
      recorrido: { recorridoId: 50, estado: "cancelado" },
    });

    expect(c.viaje).toBeNull();

    const visible = estadoVisibleUnidad(c, AHORA + 1000);
    expect(visible.clave).toBe("salida_cancelada");

    // Pasado el aviso, vuelve a estado neutro (unidad en servicio)
    const despues = estadoVisibleUnidad(c, AHORA + 10 * 60 * 1000);
    expect(despues.clave).toBe("sin_salida");

  });

});


describe("7-9. Viaje iniciado, ubicacion y parada alcanzada", () => {

  test("viaje:iniciado pasa a EN RUTA", () => {

    const [c] = evento([camionBase()], "viaje:iniciado", {
      recorrido: {
        recorridoId: 50, estado: "en_ruta", direccion: "ida",
        origen: { id: MCD.id, nombre: MCD.nombre },
        destino: { id: UPD.id, nombre: UPD.nombre },
        horaInicioReal: "2026-08-08T12:10:00.000Z",
      },
    });

    expect(c.viaje.estado).toBe("en_ruta");
    expect(estadoVisibleUnidad(c, AHORA).clave).toBe("en_ruta");

  });


  test("unidad:ubicacion actualiza posicion, estado y siguiente parada", () => {

    let camiones = evento([camionBase()], "viaje:iniciado", {
      recorrido: { recorridoId: 50, estado: "en_ruta", direccion: "ida" },
    });

    camiones = evento(camiones, "unidad:ubicacion", {
      latitud: 24.0264, longitud: -104.6460,
      fuente_gps: "real",
      estado_recorrido: "en_ruta",
      direccion: "ida",
      ultima_parada_id: 1,
      siguiente_parada: { id: 2, nombre: "Parque Nazas" },
    });

    const c = camiones[0];

    expect(c.lat).toBeCloseTo(24.0264);
    expect(c.siguienteId).toBe(2);
    expect(c.siguienteParada).toBe("Parque Nazas");

  });


  test("parada:alcanzada marca la parada y la siguiente", () => {

    let camiones = evento([camionBase()], "viaje:iniciado", {
      recorrido: {
        recorridoId: 50, estado: "en_ruta", direccion: "ida",
        origen: { id: MCD.id }, destino: { id: UPD.id },
      },
    });

    camiones = evento(camiones, "parada:alcanzada", {
      parada: { id: 2, nombre: "Parque Nazas", orden: 2 },
      siguiente_parada: { id: 3, nombre: "Chedraui Nazas", orden: 3 },
    });

    const c = camiones[0];

    expect(c.ultimaParadaId).toBe(2);
    expect(c.siguienteId).toBe(3);

    const alcanzadas = paradasAlcanzadas(PARADAS, c.viaje, c.ultimaParadaId);
    expect(alcanzadas.has(MCD.id)).toBe(true);
    expect(alcanzadas.has(2)).toBe(true);
    expect(alcanzadas.has(3)).toBe(false);

  });

});


describe("10-14. Llegada a UPD, regreso, nueva salida, cierres", () => {

  test("10+22. viaje:en_destino: llego a UPD (que NO es UTD)", () => {

    let camiones = evento([camionBase()], "viaje:iniciado", {
      recorrido: {
        recorridoId: 50, estado: "en_ruta", direccion: "ida",
        origen: { id: MCD.id, nombre: MCD.nombre },
        destino: { id: UPD.id, nombre: UPD.nombre },
      },
    });

    camiones = evento(camiones, "viaje:en_destino", {
      recorridoId: 50,
      direccion: "ida",
      destino: { id: UPD.id, nombre: UPD.nombre, orden: UPD.orden },
    });

    const c = camiones[0];

    expect(estadoVisibleUnidad(c, AHORA).clave).toBe("en_destino");
    expect(c.ultimaParadaId).toBe(UPD.id);
    expect(c.ultimaParadaId).not.toBe(UTD.id);
    expect(c.siguienteId).toBeNull();

    // La IDA completa quedo alcanzada, incluidas UTD y UPD
    const alcanzadas = paradasAlcanzadas(PARADAS, c.viaje, c.ultimaParadaId);
    expect(alcanzadas.size).toBe(11);
    expect(alcanzadas.has(UTD.id)).toBe(true);
    expect(alcanzadas.has(UPD.id)).toBe(true);

  });


  test("11+12. nueva salida de REGRESO reemplaza el viaje anterior", () => {

    let camiones = evento([camionBase()], "viaje:en_destino", {
      recorridoId: 50, destino: { id: UPD.id },
    });

    camiones = evento(camiones, "salida:programada", {
      recorrido: {
        recorridoId: 60, estado: "esperando_salida", direccion: "regreso",
        origen: { id: UPD.id, nombre: UPD.nombre },
        destino: { id: MCD.id, nombre: MCD.nombre },
        horaProgramadaSalida: "2026-08-08T13:00:00.000Z",
      },
    });

    const c = camiones[0];

    expect(c.viaje.recorridoId).toBe(60);
    expect(c.viaje.direccion).toBe("regreso");
    expect(c.viaje.origen.id).toBe(UPD.id);
    expect(c.viaje.destino.id).toBe(MCD.id);
    expect(estadoVisibleUnidad(c, AHORA).clave).toBe("esperando_salida");

  });


  test("13. viaje:finalizado limpia el viaje", () => {

    const [c] = evento([camionBase()], "viaje:finalizado", {
      recorrido: { recorridoId: 50, estado: "finalizado" },
    });

    expect(c.viaje).toBeNull();
    expect(estadoVisibleUnidad(c, AHORA).clave).toBe("sin_salida");

  });


  test("14. jornada:finalizada deja la unidad fuera de servicio", () => {

    const [c] = evento([camionBase()], "jornada:finalizada", {
      jornadaId: 7,
    });

    expect(c.viaje).toBeNull();
    expect(c.estadoUnidad).toBe("fuera_servicio");
    expect(c.enLinea).toBe(false);
    expect(estadoVisibleUnidad(c, AHORA).clave).toBe("sin_informacion");

  });

});


describe("15-20. Conexion, fallback y AppState (estrategia)", () => {

  test("socket conectado y en foreground → polling ligero 30 s", () => {
    expect(intervaloPolling(true, true)).toBe(30000);
  });

  test("socket desconectado y en foreground → fallback 10 s", () => {
    expect(intervaloPolling(false, true)).toBe(10000);
  });

  test("app en background → sin polling (con o sin socket)", () => {
    expect(intervaloPolling(true, false)).toBeNull();
    expect(intervaloPolling(false, false)).toBeNull();
  });

});


describe("18. Ubicacion obsoleta: honestidad de datos", () => {

  test("con datos recientes NO es obsoleta; pasado el umbral SI", () => {

    const c = camionBase();

    const fresca = estadoVisibleUnidad(c, AHORA);
    expect(fresca.obsoleta).toBe(false);

    const vieja = estadoVisibleUnidad(
      c,
      AHORA + (UMBRAL_OBSOLETO_SEGUNDOS + 10) * 1000
    );
    expect(vieja.obsoleta).toBe(true);
    expect(vieja.segundosDesde).toBeGreaterThan(UMBRAL_OBSOLETO_SEGUNDOS);

  });


  test("sin informacion temporal alguna, se marca obsoleta", () => {

    const c = { ...camionBase(), ultimaInfoMs: null };

    expect(estadoVisibleUnidad(c, AHORA).obsoleta).toBe(true);

  });


  test("C8: unidad sin coordenadas conserva el camion con lat/lng null (no en 0,0)", () => {

    const sinGps = camionDesdeRest(
      { id: 9, ruta_id: 1 },
      {
        ...UBIC_REST,
        unidad: { ...UBIC_REST.unidad, id: 9, latitud: null, longitud: null },
      },
      null,
      AHORA
    );

    expect(sinGps).not.toBeNull();          // el camion se conserva
    expect(sinGps.lat).toBeNull();          // sin marcador en (0,0)
    expect(sinGps.lng).toBeNull();
    expect(sinGps.viaje.estado).toBe("esperando_salida"); // hero/cuenta intactos

  });


  test("I17: parada:alcanzada y unidad:ubicacion anulan distancia/ETA viejos", () => {

    const conEta = { ...camionBase(), distancia: 850, minutos: 3 };

    const [trasParada] = evento([conEta], "parada:alcanzada", {
      parada: { id: 2, nombre: "Parque Nazas" },
      siguiente_parada: { id: 3, nombre: "Chedraui Nazas" },
    });

    expect(trasParada.siguienteParada).toBe("Chedraui Nazas");
    expect(trasParada.distancia).toBeNull();
    expect(trasParada.minutos).toBeNull();

    const [trasUbic] = evento([conEta], "unidad:ubicacion", {
      latitud: 24.02, longitud: -104.64, fuente_gps: "real",
      siguiente_parada: { id: 3, nombre: "Chedraui Nazas" },
    });

    expect(trasUbic.distancia).toBeNull();
    expect(trasUbic.minutos).toBeNull();

  });


  test("niveles de GPS: en_vivo (≤30s), reciente (≤120s), sin_ubicacion", () => {

    expect(nivelGps(3)).toBe("en_vivo");
    expect(nivelGps(30)).toBe("en_vivo");
    expect(nivelGps(42)).toBe("reciente");
    expect(nivelGps(120)).toBe("reciente");
    expect(nivelGps(121)).toBe("sin_ubicacion");
    expect(nivelGps(null)).toBe("sin_ubicacion");

  });

});


describe("21. Eventos duplicados (idempotencia)", () => {

  test("recibir el mismo evento dos veces produce el mismo estado", () => {

    const datos = {
      recorrido: {
        recorridoId: 50, estado: "en_ruta", direccion: "ida",
        origen: { id: MCD.id, nombre: MCD.nombre },
        destino: { id: UPD.id, nombre: UPD.nombre },
      },
    };

    const unaVez = evento([camionBase()], "viaje:iniciado", datos);
    const dosVeces = evento(unaVez, "viaje:iniciado", datos);

    expect(dosVeces).toEqual(unaVez);

    // parada:alcanzada duplicada tampoco duplica nada
    const datosParada = {
      parada: { id: 2, nombre: "Parque Nazas" },
      siguiente_parada: { id: 3, nombre: "Chedraui Nazas" },
    };

    const a = evento(unaVez, "parada:alcanzada", datosParada);
    const b = evento(a, "parada:alcanzada", datosParada);

    expect(b).toEqual(a);

  });


  test("eventos de otra unidad no afectan (ni rompen) el estado", () => {

    const antes = [camionBase()];
    const despues = aplicarEvento(
      antes,
      "salida:cancelada",
      { unidadId: 999 },
      AHORA
    );

    expect(despues).toEqual(antes);

  });

});


describe("23-24. Direccion IDA y REGRESO (sin logica circular)", () => {

  const viajeIda = normalizarViaje({
    recorridoId: 1, estado: "en_ruta", direccion: "ida",
    origen: { id: MCD.id }, destino: { id: UPD.id },
  });

  const viajeRegreso = normalizarViaje({
    recorridoId: 2, estado: "en_ruta", direccion: "regreso",
    origen: { id: UPD.id }, destino: { id: MCD.id },
  });


  test("IDA: la linea va de McDonald's a UPD y alcanza en orden ascendente", () => {

    const orden = paradasEnOrdenDeViaje(PARADAS, "ida");
    expect(orden[0].id).toBe(MCD.id);
    expect(orden[orden.length - 1].id).toBe(UPD.id);

    // Ultima alcanzada: Chedraui (orden 3)
    const alcanzadas = paradasAlcanzadas(PARADAS, viajeIda, 3);
    expect([...alcanzadas].sort((x, y) => x - y)).toEqual([1, 2, 3]);
    expect(alcanzadas.has(UTD.id)).toBe(false);

  });


  test("REGRESO: la linea va de UPD a McDonald's y alcanza en orden descendente", () => {

    const orden = paradasEnOrdenDeViaje(PARADAS, "regreso");
    expect(orden[0].id).toBe(UPD.id);
    expect(orden[orden.length - 1].id).toBe(MCD.id);

    // Regreso: ya paso por UPD (11), UTD (10) y Oxxo Mezquital (9)
    const alcanzadas = paradasAlcanzadas(PARADAS, viajeRegreso, 9);
    expect([...alcanzadas].sort((x, y) => x - y)).toEqual([9, 10, 11]);

    // Las del inicio de la ruta NO estan alcanzadas
    expect(alcanzadas.has(MCD.id)).toBe(false);
    expect(alcanzadas.has(2)).toBe(false);

  });


  test("sin viaje no hay paradas alcanzadas (no se inventa)", () => {

    expect(paradasAlcanzadas(PARADAS, null, 5).size).toBe(0);
    expect(paradasAlcanzadas(PARADAS, viajeIda, null).size).toBe(0);

  });

});
