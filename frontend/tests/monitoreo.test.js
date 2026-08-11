// =========================================================
// PRUEBAS DEL PANEL DE SUPERVISION (Fase 6)
// Nucleo puro src/estado/monitoreo.js + reloj src/servicios/tiempo.js
// =========================================================

import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";

import {
  unidadDesdeRest,
  aplicarEvento,
  estadoVisibleUnidad,
  paradasAlcanzadas,
  paradasEnOrdenDeViaje,
  resumenDashboard,
  filtrarUnidades,
  intervaloPolling,
  formatearVelocidad,
  formatearRumbo,
  normalizarViaje,
  ESTADOS_UI,
  INCIDENTES,
  UMBRAL_OBSOLETO_SEGUNDOS,
} from "../src/estado/monitoreo";

import {
  registrarHoraServidor,
  ahoraServidor,
  restanteHasta,
} from "../src/servicios/tiempo";


// Fixture: refleja el seed real (11 paradas; UTD=10, UPD=11)
const PARADAS = Array.from({ length: 11 }, (_, i) => ({
  id: i + 1,
  orden: i + 1,
  nombre: [
    "McDonalds Barrilito", "Parque Nazas", "Chedraui Nazas",
    "Gasolinera Pemex", "Oxxo Nazas", "Maquila Carhartt",
    "Oxxo Colegio del Real", "Colegio Rex", "Oxxo Mezquital",
    "Universidad Tecnologica de Durango",
    "Universidad Pedagogica de Durango",
  ][i],
  latitud: 24 + i * 0.001,
  longitud: -104.64,
}));

const MCD = PARADAS[0];
const UTD = PARADAS[9];
const UPD = PARADAS[10];

const AHORA = 1_000_000_000_000;


const UBIC = {
  viaje: {
    recorrido_id: 9,
    estado: "esperando_salida",
    direccion: "ida",
    origen: { id: MCD.id, nombre: MCD.nombre },
    destino: { id: UPD.id, nombre: UPD.nombre },
    hora_programada_salida: "2026-08-08T12:10:00.000Z",
  },
  incidente: null,
  unidad: {
    id: 1, nombre: "Ruta Azul 01", estado: "en_servicio",
    latitud: "24.03274505", longitud: "-104.64011606",
    ultima_parada_id: 1,
  },
  ruta: { id: 1, nombre: "Ruta Azul", color: "#378ADD" },
  conexion: { en_linea: true, segundos_desde_actualizacion: 4 },
};

const base = () =>
  unidadDesdeRest({ id: 1, ruta_id: 1 }, UBIC, null, AHORA);

const evento = (unidades, nombre, datos, ahora = AHORA) =>
  aplicarEvento(unidades, nombre, { unidadId: 1, ...datos }, ahora);



describe("Estado inicial y dashboard (casos 3, 4)", () => {

  test("la unidad se construye desde REST con viaje y conexion", () => {
    const u = base();
    expect(u.viaje.estado).toBe("esperando_salida");
    expect(u.viaje.destino.id).toBe(UPD.id);
    expect(u.enLinea).toBe(true);
    expect(u.lat).toBeCloseTo(24.03274505);
  });

  test("resumenDashboard cuenta estados correctamente", () => {
    const esperando = base();
    const enRuta = evento([base()], "viaje:iniciado", {
      recorrido: { recorridoId: 9, estado: "en_ruta", direccion: "ida" },
    })[0];
    // en_linea solo existe con en_servicio (contrato del backend)
    const fuera = { ...base(), estadoUnidad: "fuera_servicio", viaje: null, enLinea: false };
    const conIncidente = { ...enRuta, incidente: { tipo: "averia" } };

    const r = resumenDashboard(
      [esperando, enRuta, fuera, conIncidente],
      AHORA
    );

    expect(r.total).toBe(4);
    expect(r.esperandoSalida).toBe(1);
    expect(r.enRuta).toBe(2);
    expect(r.fueraServicio).toBe(1);
    expect(r.incidentes).toBe(1);
    expect(r.gpsEnVivo).toBe(3);
  });

});


describe("Salidas y cronometro (casos 13, 14)", () => {

  let espia;
  beforeEach(() => { espia = vi.spyOn(Date, "now").mockReturnValue(AHORA); });
  afterEach(() => espia.mockRestore());

  test("salida:programada/actualizada/cancelada actualizan el estado", () => {
    let unidades = [{ ...base(), viaje: null }];

    unidades = evento(unidades, "salida:programada", {
      recorrido: {
        recorridoId: 10, estado: "esperando_salida", direccion: "ida",
        origen: { id: MCD.id, nombre: MCD.nombre },
        destino: { id: UPD.id, nombre: UPD.nombre },
        horaProgramadaSalida: "2026-08-08T12:15:00.000Z",
      },
    });
    expect(estadoVisibleUnidad(unidades[0], AHORA).clave).toBe("esperando_salida");

    unidades = evento(unidades, "salida:actualizada", {
      recorrido: { ...normalizarViaje(unidades[0].viaje), recorridoId: 10, horaProgramadaSalida: "2026-08-08T12:30:00.000Z" },
    });
    expect(unidades[0].viaje.horaProgramadaSalida).toBe("2026-08-08T12:30:00.000Z");

    unidades = evento(unidades, "salida:cancelada", {});
    expect(unidades[0].viaje).toBeNull();
    expect(estadoVisibleUnidad(unidades[0], AHORA + 1000).clave).toBe("salida_cancelada");
  });

  test("el cronometro usa horaServidor + offset, no el reloj local", () => {
    // Telefono/PC 2 minutos ADELANTADO respecto al servidor
    registrarHoraServidor(new Date(AHORA - 120_000).toISOString());

    const salida = new Date(AHORA - 120_000 + 600_000).toISOString();

    // Reloj local puro daria 8:00; con offset son 10:00 exactos
    expect(restanteHasta(salida)).toBe(600_000);
    expect(ahoraServidor()).toBe(AHORA - 120_000);
  });

});


describe("Viaje, direccion y paradas (casos 11, 12, 15-18)", () => {

  test("ida: orden ascendente hasta UPD; UTD y UPD diferenciadas", () => {
    const viaje = normalizarViaje({
      estado: "en_ruta", direccion: "ida",
      origen: { id: MCD.id }, destino: { id: UPD.id },
    });

    const orden = paradasEnOrdenDeViaje(PARADAS, "ida");
    expect(orden[0].id).toBe(MCD.id);
    expect(orden.at(-1).id).toBe(UPD.id);
    expect(orden.at(-2).id).toBe(UTD.id);
    expect(UTD.id).not.toBe(UPD.id);

    const alcanzadas = paradasAlcanzadas(PARADAS, viaje, UTD.id);
    expect(alcanzadas.size).toBe(10);
    expect(alcanzadas.has(UTD.id)).toBe(true);
    expect(alcanzadas.has(UPD.id)).toBe(false);
  });

  test("regreso: orden descendente desde UPD hasta McDonald's", () => {
    const viaje = normalizarViaje({
      estado: "en_ruta", direccion: "regreso",
      origen: { id: UPD.id }, destino: { id: MCD.id },
    });

    const orden = paradasEnOrdenDeViaje(PARADAS, "regreso");
    expect(orden[0].id).toBe(UPD.id);
    expect(orden.at(-1).id).toBe(MCD.id);

    const alcanzadas = paradasAlcanzadas(PARADAS, viaje, PARADAS[8].id);
    expect([...alcanzadas].sort((a, b) => a - b)).toEqual([9, 10, 11]);
    expect(alcanzadas.has(MCD.id)).toBe(false);
  });

  test("flujo jornada/recorrido: iniciado → parada → destino → finalizado → jornada cerrada", () => {
    let unidades = [base()];

    unidades = evento(unidades, "viaje:iniciado", {
      recorrido: {
        recorridoId: 9, estado: "en_ruta", direccion: "ida",
        origen: { id: MCD.id }, destino: { id: UPD.id },
      },
    });
    expect(estadoVisibleUnidad(unidades[0], AHORA).clave).toBe("en_ruta");

    unidades = evento(unidades, "parada:alcanzada", {
      parada: { id: 2, nombre: "Parque Nazas" },
      siguiente_parada: { id: 3, nombre: "Chedraui Nazas" },
    });
    expect(unidades[0].ultimaParadaId).toBe(2);

    unidades = evento(unidades, "viaje:en_destino", {
      destino: { id: UPD.id, nombre: UPD.nombre },
    });
    expect(estadoVisibleUnidad(unidades[0], AHORA).clave).toBe("en_destino");
    expect(unidades[0].ultimaParadaId).toBe(UPD.id);

    unidades = evento(unidades, "viaje:finalizado", {});
    expect(unidades[0].viaje).toBeNull();

    unidades = evento(unidades, "jornada:finalizada", { jornadaId: 3 });
    expect(unidades[0].estadoUnidad).toBe("fuera_servicio");
    expect(estadoVisibleUnidad(unidades[0], AHORA).clave).toBe("sin_informacion");
  });

  test("eventos duplicados son idempotentes (caso 7 socket)", () => {
    const datos = {
      recorrido: { recorridoId: 9, estado: "en_ruta", direccion: "ida" },
    };
    const una = evento([base()], "viaje:iniciado", datos);
    const dos = evento(una, "viaje:iniciado", datos);
    expect(dos).toEqual(una);
  });

});


describe("Obsolescencia y conexion (casos 8, 9, 10)", () => {

  test("ubicacion con mas de 120 s NO se presenta como en vivo", () => {
    const u = base();

    expect(estadoVisibleUnidad(u, AHORA).obsoleta).toBe(false);

    const vieja = estadoVisibleUnidad(
      u, AHORA + (UMBRAL_OBSOLETO_SEGUNDOS + 5) * 1000
    );
    expect(vieja.obsoleta).toBe(true);
  });

  test("estrategia de polling: socket principal, REST fallback, pausa oculta", () => {
    expect(intervaloPolling(true, true)).toBe(30000);   // socket OK
    expect(intervaloPolling(false, true)).toBe(10000);  // fallback
    expect(intervaloPolling(true, false)).toBeNull();   // pestana oculta
    expect(intervaloPolling(false, false)).toBeNull();
  });

});


describe("Incidentes, velocidad y rumbo (casos 19-21)", () => {

  test("tipos de incidente son los del backend, sin inventar", () => {
    expect(Object.keys(INCIDENTES).sort()).toEqual(
      ["averia", "bloqueo", "otro", "trafico"]
    );
  });

  test("velocidad y rumbo del evento se muestran; ausentes = No disponible", () => {
    let unidades = evento([base()], "unidad:ubicacion", {
      latitud: 24.02, longitud: -104.64, fuente_gps: "real",
      velocidad_kmh: 32.6, rumbo_grados: 145,
    });

    expect(formatearVelocidad(unidades[0].velocidadKmh)).toBe("33 km/h");
    expect(formatearRumbo(unidades[0].rumboGrados)).toBe("145°");

    expect(formatearVelocidad(null)).toBe("No disponible");
    expect(formatearRumbo(null)).toBe("No disponible");
  });

});


describe("Filtros y autorizacion visual (casos 2, 4, 5)", () => {

  test("filtrar por ruta, estado, en vivo e incidente", () => {
    const enRuta = evento([base()], "viaje:iniciado", {
      recorrido: { recorridoId: 9, estado: "en_ruta", direccion: "ida" },
    })[0];
    const otraRuta = { ...base(), id: 2, rutaId: 2 };
    const conIncidente = { ...enRuta, id: 3, incidente: { tipo: "averia" } };

    const todas = [enRuta, otraRuta, conIncidente];

    expect(filtrarUnidades(todas, { rutaId: 1 }, AHORA).length).toBe(2);
    expect(filtrarUnidades(todas, { estado: "en_ruta" }, AHORA).length).toBe(2);
    expect(filtrarUnidades(todas, { soloIncidentes: true }, AHORA).length).toBe(1);
    expect(
      filtrarUnidades(todas, { soloEnVivo: true }, AHORA + 10 * 60_000).length
    ).toBe(0); // todo obsoleto → nada "en vivo"
  });

  test("todas las claves de estado tienen etiqueta accesible (texto)", () => {
    for (const clave of ["esperando_salida", "en_ruta", "en_destino", "salida_cancelada", "sin_salida", "sin_informacion", "finalizado", "cancelado"]) {
      expect(ESTADOS_UI[clave].texto.length).toBeGreaterThan(0);
      expect(ESTADOS_UI[clave].color).toMatch(/^#/);
    }
  });

});
