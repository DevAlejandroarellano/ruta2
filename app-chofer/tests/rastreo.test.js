// =========================================================
// PRUEBAS: UN SOLO WATCHER GPS (hallazgo F2, prueba de campo
// 2026-08-09: resyncs concurrentes creaban 2-3 watchers y el
// backend recibia cada ping TRIPLICADO — 881 filas en
// historial_gps donde debian ser ~294).
//
// Garantia bajo prueba: 1 recorrido activo → 1 watcher GPS,
// sin importar cuantos arranques concurrentes ocurran ni por
// que via (iniciarRastreoGPS / reanudarRastreoSiActivo).
// =========================================================

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

jest.mock("expo-constants", () => ({
  __esModule: true,
  // Expo Go: sin segundo plano (aisla la prueba al watcher
  // de primer plano, que es donde vivia la carrera).
  default: { executionEnvironment: "storeClient" },
  ExecutionEnvironment: { StoreClient: "storeClient" },
}));

jest.mock("expo-location", () => {

  // Contadores del mock: cuantos watchers se CREARON y
  // cuantos siguen ACTIVOS (creados - liberados).
  const estadoMock = { creados: 0, activos: 0 };

  return {
    __esModule: true,
    __estadoMock: estadoMock,

    Accuracy: { High: 4 },

    hasServicesEnabledAsync: jest.fn(async () => true),

    requestForegroundPermissionsAsync:
      jest.fn(async () => ({ status: "granted" })),

    requestBackgroundPermissionsAsync:
      jest.fn(async () => ({ status: "granted" })),

    hasStartedLocationUpdatesAsync: jest.fn(async () => false),
    startLocationUpdatesAsync: jest.fn(async () => {}),
    stopLocationUpdatesAsync: jest.fn(async () => {}),

    watchPositionAsync: jest.fn(async () => {

      // Crear un watch REAL tarda: esta espera reproduce la
      // ventana en la que ocurria la carrera de la prueba de
      // campo (varios arranques en vuelo a la vez).
      await new Promise((resolver) => setTimeout(resolver, 10));

      estadoMock.creados++;
      estadoMock.activos++;

      let vivo = true;

      return {
        remove: () => {
          if(vivo){
            vivo = false;
            estadoMock.activos--;
          }
        },
      };

    }),
  };

});

jest.mock("../src/servicios/auth.servicio", () => ({
  obtenerTokenActual: jest.fn(async () => "token-prueba"),
}));

jest.mock("../src/configuracion/api", () => ({
  API_URL: "http://localhost:3000/api",
}));

jest.mock("../src/servicios/tiempo.servicio", () => ({
  registrarHoraServidor: jest.fn(),
}));


import * as Location from "expo-location";

import {
  iniciarRastreoGPS,
  reanudarRastreoSiActivo,
  detenerRastreoGPS,
  guardarUnidadActiva,
} from "../src/servicios/gps.servicio";


const mock = Location.__estadoMock;


afterEach(async () => {
  await detenerRastreoGPS();
});


describe("Watcher GPS unico", () => {

  test("13. tres arranques CONCURRENTES crean UN solo watcher", async () => {

    const creadosAntes = mock.creados;

    await Promise.all([
      iniciarRastreoGPS(1, null),
      iniciarRastreoGPS(1, null),
      iniciarRastreoGPS(1, null),
    ]);

    expect(mock.creados - creadosAntes).toBe(1);
    expect(mock.activos).toBe(1);

  });


  test("12. resyncs concurrentes por AMBAS vias dejan un solo watcher activo", async () => {

    await guardarUnidadActiva(1);

    await Promise.all([
      iniciarRastreoGPS(1, null),
      reanudarRastreoSiActivo(null),
      reanudarRastreoSiActivo(null),
    ]);

    // La garantia dura: pase lo que pase, UN watcher activo.
    expect(mock.activos).toBe(1);

  });


  test("14. arranques SUCESIVOS reemplazan el watcher (nunca lo duplican)", async () => {

    await iniciarRastreoGPS(1, null);

    expect(mock.activos).toBe(1);

    // Reanudar despues (p.ej. reapertura de la app): el watch
    // anterior se libera antes de crear el nuevo.
    await guardarUnidadActiva(1);
    await reanudarRastreoSiActivo(null);

    expect(mock.activos).toBe(1);

  });


  test("14b. detener durante un arranque en vuelo no deja watchers huerfanos", async () => {

    const arranque = iniciarRastreoGPS(1, null);

    // Detener ANTES de que el watch termine de crearse.
    await detenerRastreoGPS();

    await arranque;

    expect(mock.activos).toBe(0);

  });

});
