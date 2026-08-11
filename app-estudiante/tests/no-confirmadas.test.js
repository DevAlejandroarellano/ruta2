// =========================================================
// PRUEBAS: PARADAS "NO CONFIRMADAS" (~)
//
// Correccion derivada de la prueba de campo 2026-08-09: cuando
// el backend avanza por salto (ventana N+2..N+3), las paradas
// intermedias llegan en `omitidas` (evento parada:alcanzada) y
// en `viaje.paradas_no_confirmadas` (REST). El nucleo debe
// acumularlas, no duplicarlas y reiniciarlas con cada viaje.
// =========================================================

import {
  camionDesdeRest,
  aplicarEvento,
} from "../src/estado/viaje.estado";


const AHORA = 1_000_000_000_000;


const CAMION_BASE = {
  id: 1,
  nombre: "Ruta Azul 01",
  ruta_id: 1,
  lat: 24.0,
  lng: -104.64,
  estadoUnidad: "en_servicio",
  enLinea: true,
  ultimaInfoMs: AHORA,
  viaje: {
    recorridoId: 25,
    estado: "en_ruta",
    direccion: "ida",
    origen: { id: 1, nombre: "McDonalds Barrilito" },
    destino: { id: 11, nombre: "Universidad Pedagogica de Durango" },
  },
  ultimaParadaId: 6,
  noConfirmadasIds: [],
  espera: null,
  incidente: null,
  siguienteParada: "Oxxo Colegio del Real",
  siguienteId: 7,
  distancia: 400,
  minutos: 2,
  salidaCanceladaMs: null,
};


// Evento real del backend: salto a Colegio Rex (8) dejando a
// Oxxo Colegio del Real (7) sin confirmar.
const EVENTO_SALTO = {
  unidadId: 1,
  recorridoId: 25,
  direccion: "ida",
  parada: { id: 8, nombre: "Colegio Rex", orden: 8 },
  siguiente_parada: { id: 9, nombre: "Oxxo Mezquital", orden: 9 },
  omitidas: [{ id: 7, nombre: "Oxxo Colegio del Real", orden: 7 }],
};


describe("parada:alcanzada con omitidas", () => {

  test("acumula las paradas no confirmadas del salto", () => {

    const [c] = aplicarEvento(
      [CAMION_BASE],
      "parada:alcanzada",
      EVENTO_SALTO,
      AHORA
    );

    expect(c.noConfirmadasIds).toEqual([7]);
    expect(c.ultimaParadaId).toBe(8);
    expect(c.siguienteId).toBe(9);

  });


  test("es idempotente: repetir el evento no duplica ids", () => {

    let lista = aplicarEvento(
      [CAMION_BASE],
      "parada:alcanzada",
      EVENTO_SALTO,
      AHORA
    );

    lista = aplicarEvento(
      lista,
      "parada:alcanzada",
      EVENTO_SALTO,
      AHORA + 4000
    );

    expect(lista[0].noConfirmadasIds).toEqual([7]);

  });


  test("un avance normal (sin omitidas) conserva las previas", () => {

    const conSalto = {
      ...CAMION_BASE,
      ultimaParadaId: 8,
      noConfirmadasIds: [7],
    };

    const [c] = aplicarEvento(
      [conSalto],
      "parada:alcanzada",
      {
        unidadId: 1,
        parada: { id: 9, nombre: "Oxxo Mezquital", orden: 9 },
        siguiente_parada: { id: 10, nombre: "UTD", orden: 10 },
      },
      AHORA
    );

    expect(c.noConfirmadasIds).toEqual([7]);
    expect(c.ultimaParadaId).toBe(9);

  });

});


describe("reinicio por cambio de viaje", () => {

  const CON_SALTO = { ...CAMION_BASE, noConfirmadasIds: [7] };

  test.each([
    ["salida:programada", { unidadId: 1, recorrido: { recorridoId: 26, estado: "esperando_salida", direccion: "regreso" } }],
    ["salida:cancelada", { unidadId: 1 }],
    ["viaje:finalizado", { unidadId: 1, recorridoId: 25 }],
    ["jornada:finalizada", { unidadId: 1, jornadaId: 8 }],
  ])("%s limpia las no confirmadas", (nombre, datos) => {

    const [c] = aplicarEvento([CON_SALTO], nombre, datos, AHORA);

    expect(c.noConfirmadasIds).toEqual([]);

  });

});


describe("hidratacion REST", () => {

  test("toma viaje.paradas_no_confirmadas del backend", () => {

    const camion = camionDesdeRest(
      { id: 1, ruta_id: 1 },
      {
        unidad: {
          id: 1,
          nombre: "Ruta Azul 01",
          estado: "en_servicio",
          latitud: 24.0,
          longitud: -104.64,
          ultima_parada_id: 8,
        },
        viaje: {
          recorrido_id: 25,
          estado: "en_ruta",
          direccion: "ida",
          paradas_no_confirmadas: [7],
        },
        conexion: { en_linea: true, segundos_desde_actualizacion: 5 },
      },
      null,
      AHORA
    );

    expect(camion.noConfirmadasIds).toEqual([7]);

  });


  test("sin el campo, queda lista vacia (nunca undefined)", () => {

    const camion = camionDesdeRest(
      { id: 1, ruta_id: 1 },
      null,
      null,
      AHORA
    );

    expect(camion.noConfirmadasIds).toEqual([]);

  });

});
