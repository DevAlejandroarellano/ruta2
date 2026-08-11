// src/servicios/gps.servicio.js
//
// Rastreo GPS del chofer con relevo primer plano / segundo plano.
//
//   • Mientras la app está abierta (primer plano), un watch envía la
//     ubicación al backend y recibe de vuelta el "seguimiento"
//     (próxima parada, distancia, parada alcanzada). Esto funciona
//     en Expo Go y en dev build.
//
//   • Al minimizar la app (solo dev build), toma el relevo la tarea
//     de segundo plano (ubicacion.tarea.js). Al volver al primer
//     plano, el watch retoma el envío. Así nunca se envía doble.
//
// Envío al backend:
//   PUT /api/gps/actualizar  →  { unidad, seguimiento }


import * as Location from "expo-location";

import {
  AppState,
} from "react-native";

import Constants, {
  ExecutionEnvironment,
} from "expo-constants";

import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  obtenerTokenActual,
} from "./auth.servicio";

import {
  API_URL,
} from "../configuracion/api";

import {
  registrarHoraServidor,
} from "./tiempo.servicio";



// =========================================================
// CONSTANTES
// =========================================================


export const TAREA_UBICACION =
  "rastreo-ubicacion-chofer";


const CLAVE_UNIDAD_ACTIVA =
  "unidad_activa_id";

const CLAVE_INICIO_RECORRIDO =
  "inicio_recorrido_ts";

const CLAVE_ESPERA =
  "espera_salida";

const CLAVE_INCIDENTE =
  "incidente_activo";

const CLAVE_COLA_GPS =
  "cola_gps_pendiente";

// Maximo de puntos pendientes guardados sin conexion.
// Al superar el limite se descartan los MAS ANTIGUOS.
const MAX_COLA_GPS = 200;



// ¿Estamos en Expo Go? (ahí NO hay ubicación en segundo plano)
export const ES_EXPO_GO =
  Constants.executionEnvironment ===
    ExecutionEnvironment.StoreClient;



// Opciones del rastreo en segundo plano (dev build)
const OPCIONES_SEGUNDO_PLANO = {

  accuracy:
    Location.Accuracy.High,

  timeInterval:
    10000,

  distanceInterval:
    15,

  pausesUpdatesAutomatically:
    false,

  showsBackgroundLocationIndicator:
    true,

  foregroundService: {

    notificationTitle:
      "Ruta Durango · Recorrido activo",

    notificationBody:
      "Compartiendo la ubicación del camión con los estudiantes.",

    notificationColor:
      "#208AEF",

  },

};



// Suscripciones activas
let suscripcionPrimerPlano = null;

let suscripcionAppState = null;




// =========================================================
// UNIDAD DEL RECORRIDO ACTIVO
// =========================================================


export async function guardarUnidadActiva(
  unidadId
){

  await AsyncStorage.setItem(
    CLAVE_UNIDAD_ACTIVA,
    String(unidadId)
  );

}



export async function obtenerUnidadActiva(){

  const valor =
    await AsyncStorage.getItem(
      CLAVE_UNIDAD_ACTIVA
    );


  if(!valor){

    return null;

  }


  return Number(valor);

}



export async function limpiarUnidadActiva(){

  await AsyncStorage.removeItem(
    CLAVE_UNIDAD_ACTIVA
  );

}




// =========================================================
// HORA DE INICIO DEL RECORRIDO (para el cronómetro)
// =========================================================


export async function guardarInicioRecorrido(
  timestamp
){

  await AsyncStorage.setItem(
    CLAVE_INICIO_RECORRIDO,
    String(timestamp)
  );

}



export async function obtenerInicioRecorrido(){

  const valor =
    await AsyncStorage.getItem(
      CLAVE_INICIO_RECORRIDO
    );


  if(!valor){

    return null;

  }


  return Number(valor);

}




// =========================================================
// ESPERA / SALIDA PROGRAMADA (persistencia local)
//
// Guardamos { paradaNombre, saleEn } para poder mostrar la
// cuenta regresiva aunque se recargue la app.
// =========================================================


export async function guardarEspera(
  espera
){

  await AsyncStorage.setItem(
    CLAVE_ESPERA,
    JSON.stringify(espera)
  );

}



export async function obtenerEspera(){

  const valor =
    await AsyncStorage.getItem(
      CLAVE_ESPERA
    );


  if(!valor){

    return null;

  }


  try{

    return JSON.parse(valor);

  }catch{

    return null;

  }

}



export async function limpiarEspera(){

  await AsyncStorage.removeItem(
    CLAVE_ESPERA
  );

}




// =========================================================
// INCIDENTE ACTIVO (persistencia local)
// =========================================================


export async function guardarIncidenteLocal(
  incidente
){

  await AsyncStorage.setItem(
    CLAVE_INCIDENTE,
    JSON.stringify(incidente)
  );

}



export async function obtenerIncidenteLocal(){

  const valor =
    await AsyncStorage.getItem(
      CLAVE_INCIDENTE
    );

  if(!valor){ return null; }

  try{
    return JSON.parse(valor);
  }catch{
    return null;
  }

}



export async function limpiarIncidenteLocal(){

  await AsyncStorage.removeItem(
    CLAVE_INCIDENTE
  );

}




// =========================================================
// ENVIAR UNA UBICACIÓN AL BACKEND
//
// PUT /api/gps/actualizar
// Devuelve { unidad, seguimiento } con la próxima parada, etc.
// =========================================================


export async function enviarUbicacion(
  unidadId,
  coords
){


  const token =
    await obtenerTokenActual();


  // Velocidad y rumbo REALES del GPS del telefono (si existen).
  // speed llega en m/s → se convierte a km/h. Nada se inventa:
  // si el dispositivo no los reporta, no se envian.
  const velocidadKmh =
    Number.isFinite(coords.speed) && coords.speed >= 0
      ? coords.speed * 3.6
      : null;

  const rumboGrados =
    Number.isFinite(coords.heading) && coords.heading >= 0
      ? coords.heading
      : null;


  // Timeout: una red colgada no debe congelar el envio.
  const controlador = new AbortController();

  const temporizador = setTimeout(
    () => controlador.abort(),
    10000
  );


  let respuesta;

  try{

    respuesta = await fetch(

      `${API_URL}/gps/actualizar`,

      {

        method: "PUT",

        headers: {

          "Content-Type":
            "application/json",

          Authorization:
            `Bearer ${token}`,

        },

        body: JSON.stringify({

          unidadId,

          latitud:
            coords.latitude,

          longitud:
            coords.longitude,

          precision:
            coords.accuracy,

          ...(velocidadKmh !== null
            ? { velocidad: velocidadKmh }
            : {}),

          ...(rumboGrados !== null
            ? { rumbo: rumboGrados }
            : {}),

        }),

        signal: controlador.signal,

      }

    );

  }catch(e){

    // Fallo de RED (sin internet / timeout): el punto puede
    // guardarse en la cola offline para reenviarse despues.
    const error = new Error(
      "Sin conexion. Tu ubicación se guardará y se enviará al reconectar."
    );

    error.esRed = true;

    throw error;

  }finally{

    clearTimeout(temporizador);

  }



  const datos =
    await respuesta
      .json()
      .catch(() => ({}));


  // Reloj sincronizado con cada envio.
  registrarHoraServidor(datos.horaServidor);


  if(!respuesta.ok){

    // Rechazo del BACKEND (no es un problema de red): no se
    // encola; la UI debe resincronizar su estado.
    const error = new Error(

      datos.error ||
      datos.mensaje ||
      "No se pudo enviar la ubicación."

    );

    error.codigoHttp = respuesta.status;

    throw error;

  }



  return datos;

}




// =========================================================
// COLA OFFLINE DE UBICACIONES
//
// Si el autobus pierde internet, los puntos GPS REALES se
// guardan localmente y se reenvian EN ORDEN al reconectar.
// El backend reproduce el avance de paradas correctamente
// porque recibe los puntos en la misma secuencia en que
// ocurrieron. Nunca se inventan posiciones.
// =========================================================


async function leerColaGps(){

  const crudo =
    await AsyncStorage.getItem(CLAVE_COLA_GPS);

  if(!crudo){ return []; }

  try{

    const lista = JSON.parse(crudo);

    return Array.isArray(lista) ? lista : [];

  }catch{

    return [];

  }

}


export async function encolarPuntoGps(coords){

  const cola = await leerColaGps();

  cola.push({
    latitude: coords.latitude,
    longitude: coords.longitude,
    accuracy: coords.accuracy ?? null,
    speed: coords.speed ?? null,
    heading: coords.heading ?? null,
    ts: Date.now(),
  });

  // Limite: descartar los mas antiguos
  while(cola.length > MAX_COLA_GPS){
    cola.shift();
  }

  await AsyncStorage.setItem(
    CLAVE_COLA_GPS,
    JSON.stringify(cola)
  );

  return cola.length;

}


export async function tamanoColaGps(){

  const cola = await leerColaGps();

  return cola.length;

}


// Lock de reentrancia (hallazgo I6): el watch dispara un intento
// de vaciado en cada callback; al recuperar cobertura con muchos
// puntos, dos vaciados en paralelo duplicaban envios y corrompian
// la cola (read-modify-write sin candado).
let vaciandoCola = false;

// Reenvia la cola en orden (FIFO). Se detiene al primer fallo
// de red (se reintenta despues). Los rechazos del backend
// descartan el punto (p.ej. el viaje ya termino).
export async function vaciarColaGps(unidadId){

  if(vaciandoCola){ return 0; }

  vaciandoCola = true;

  try{

  let cola = await leerColaGps();

  if(cola.length === 0){ return 0; }

  let enviados = 0;

  while(cola.length > 0){

    const punto = cola[0];

    try{

      await enviarUbicacion(unidadId, punto);

      cola.shift();
      enviados++;

    }catch(e){

      if(e.esRed){
        // Sigue sin red: conservar lo pendiente.
        break;
      }

      // Rechazo del backend: ese punto ya no es valido.
      cola.shift();

    }

  }

  await AsyncStorage.setItem(
    CLAVE_COLA_GPS,
    JSON.stringify(cola)
  );

  return enviados;

  }finally{

    vaciandoCola = false;

  }

}


export async function limpiarColaGps(){

  await AsyncStorage.removeItem(CLAVE_COLA_GPS);

}




// =========================================================
// SERVICIOS DE UBICACION DEL TELEFONO (GPS apagado)
// =========================================================


export async function verificarServiciosUbicacion(){

  const activos =
    await Location.hasServicesEnabledAsync().catch(() => false);

  return activos;

}




// =========================================================
// PERMISOS DE UBICACIÓN
// =========================================================


export async function solicitarPermisosUbicacion(){


  // GPS del telefono apagado: avisar claro antes que nada.
  const serviciosActivos =
    await verificarServiciosUbicacion();


  if(!serviciosActivos){

    throw new Error(
      "El GPS del teléfono está apagado. Activa la ubicación para poder compartir tu posición."
    );

  }


  const primerPlano =
    await Location.requestForegroundPermissionsAsync();


  if(primerPlano.status !== "granted"){

    throw new Error(
      "Se necesita permiso de ubicación para iniciar el recorrido."
    );

  }



  if(!ES_EXPO_GO){


    const segundoPlano =
      await Location.requestBackgroundPermissionsAsync();


    if(segundoPlano.status !== "granted"){

      throw new Error(
        "Activa el permiso de ubicación en modo 'Permitir siempre' " +
        "para el rastreo con la app en segundo plano."
      );

    }

  }

}




// =========================================================
// RASTREO EN PRIMER PLANO (watchPositionAsync)
//
// Envía SIEMPRE al backend y reporta el seguimiento a la UI.
//
// CANDADO DE ARRANQUE (hallazgo F2 de la prueba de campo
// 2026-08-09): varios resyncs concurrentes entraban aquí a la
// vez; cada uno veía la suscripción anterior en null, creaba
// su propio watch y solo el último quedaba referenciado — los
// demás quedaban huérfanos PERO activos (pings triplicados en
// el backend). Las llamadas concurrentes ahora COMPARTEN la
// misma promesa de arranque: 1 recorrido activo → 1 watcher.
// =========================================================


let arranquePrimerPlanoEnCurso = null;


function iniciarPrimerPlano(
  unidadId,
  alActualizar
){

  if(arranquePrimerPlanoEnCurso){

    return arranquePrimerPlanoEnCurso;

  }

  arranquePrimerPlanoEnCurso =
    crearWatchPrimerPlano(unidadId, alActualizar)
      .finally(() => {

        arranquePrimerPlanoEnCurso = null;

      });

  return arranquePrimerPlanoEnCurso;

}


async function crearWatchPrimerPlano(
  unidadId,
  alActualizar
){


  if(suscripcionPrimerPlano){

    suscripcionPrimerPlano.remove();

    suscripcionPrimerPlano = null;

  }



  const suscripcion =
    await Location.watchPositionAsync(

      {

        accuracy:
          Location.Accuracy.High,

        // 4 s (hallazgo C3): con 8 s un autobus a 40-60 km/h
        // recorria 90-130 m entre muestras y podia "saltarse"
        // el radio de llegada de las paradas.
        timeInterval:
          4000,

        distanceInterval:
          10,

      },

      async (posicion) => {


        const coords =
          posicion.coords;



        alActualizar?.({

          tipo: "ubicacion",

          coords,

          hora:
            posicion.timestamp,

        });



        try{


          // Primero, reenviar puntos pendientes (en orden).
          const reenviados =
            await vaciarColaGps(unidadId);


          const respuesta =
            await enviarUbicacion(
              unidadId,
              coords
            );



          alActualizar?.({

            tipo: "enviado",

            hora: Date.now(),

            seguimiento:
              respuesta?.seguimiento ?? null,

            // Estado OFICIAL del viaje segun el backend
            recorrido:
              respuesta?.recorrido ?? null,

            reenviados,

          });


        }catch(e){


          if(e.esRed){

            // Sin internet: guardar el punto REAL y avisar.
            const pendientes =
              await encolarPuntoGps(coords)
                .catch(() => null);

            alActualizar?.({

              tipo: "sin_conexion",

              mensaje: e.message,

              pendientes,

            });

          }else{

            // Rechazo del backend (p.ej. el viaje ya no esta
            // abierto): la UI debe resincronizar su estado.
            alActualizar?.({

              tipo: "rechazado",

              mensaje: e.message,

              codigoHttp: e.codigoHttp ?? null,

            });

          }


        }

      }

    );


  suscripcionPrimerPlano = suscripcion;

}




// =========================================================
// RELEVO A SEGUNDO PLANO (solo dev build)
// =========================================================


async function activarSegundoPlano(){


  const ya =
    await Location.hasStartedLocationUpdatesAsync(
      TAREA_UBICACION
    ).catch(() => false);


  if(!ya){

    await Location.startLocationUpdatesAsync(
      TAREA_UBICACION,
      OPCIONES_SEGUNDO_PLANO
    ).catch((e) => {

      console.log(
        "No se pudo activar el segundo plano:",
        e.message
      );

    });

  }

}



async function desactivarSegundoPlano(){


  const ya =
    await Location.hasStartedLocationUpdatesAsync(
      TAREA_UBICACION
    ).catch(() => false);


  if(ya){

    await Location.stopLocationUpdatesAsync(
      TAREA_UBICACION
    ).catch(() => {});

  }

}



// Alterna primer/segundo plano según el estado de la app.
function configurarSegundoPlano(){


  if(ES_EXPO_GO){

    return;

  }


  if(suscripcionAppState){

    suscripcionAppState.remove();

    suscripcionAppState = null;

  }


  suscripcionAppState =
    AppState.addEventListener(
      "change",
      (estadoApp) => {

        if(estadoApp === "active"){

          // Primer plano: el watch envía → apagar segundo plano
          desactivarSegundoPlano();

        }else{

          // Minimizada: la tarea toma el relevo
          activarSegundoPlano();

        }

      }
    );


  // Ahora mismo estamos en primer plano
  desactivarSegundoPlano();

}



function limpiarSegundoPlano(){


  if(suscripcionAppState){

    suscripcionAppState.remove();

    suscripcionAppState = null;

  }

}




// =========================================================
// INICIAR RASTREO
// =========================================================


// Arranques en vuelo por CUALQUIER via (iniciar / reanudar).
// Se registran de forma SINCRONA al entrar, para que detener
// pueda esperarlos y no queden watchers huerfanos (F2).
const arranquesEnVuelo = new Set();


function registrarArranque(promesa){

  arranquesEnVuelo.add(promesa);

  promesa
    .catch(() => {})
    .finally(() => {
      arranquesEnVuelo.delete(promesa);
    });

  return promesa;

}


export function iniciarRastreoGPS(
  unidadId,
  alActualizar
){

  return registrarArranque((async () => {


    await solicitarPermisosUbicacion();



    await guardarUnidadActiva(
      unidadId
    );

    await guardarInicioRecorrido(
      Date.now()
    );



    await iniciarPrimerPlano(
      unidadId,
      alActualizar
    );



    configurarSegundoPlano();

  })());

}




// =========================================================
// REANUDAR RASTREO SI HABÍA UN RECORRIDO ACTIVO
//
// Devuelve { unidadId, inicio } o null.
// =========================================================


export function reanudarRastreoSiActivo(
  alActualizar
){

  return registrarArranque((async () => {


  const unidadId =
    await obtenerUnidadActiva();


  if(!unidadId){

    return null;

  }



  const inicio =
    await obtenerInicioRecorrido();



  try{


    await iniciarPrimerPlano(
      unidadId,
      alActualizar
    );


    configurarSegundoPlano();


    return {
      unidadId,
      inicio,
    };


  }catch(e){


    console.log(
      "No se pudo reanudar el rastreo:",
      e.message
    );


    return null;


  }

  })());

}




// =========================================================
// DETENER RASTREO
// =========================================================


export async function detenerRastreoGPS(){


  // 0. Esperar los arranques EN VUELO (iniciar/reanudar): el
  //    watch que terminen de crear se libera abajo y no queda
  //    huerfano (hallazgo F2).
  while(arranquesEnVuelo.size > 0){

    await Promise.allSettled([...arranquesEnVuelo]);

  }


  // 1. Dejar de alternar planos
  limpiarSegundoPlano();



  // 2. Primer plano
  if(suscripcionPrimerPlano){

    suscripcionPrimerPlano.remove();

    suscripcionPrimerPlano = null;

  }



  // 3. Segundo plano
  await desactivarSegundoPlano();



  // 4. Limpiar estado guardado
  await limpiarUnidadActiva();

  await AsyncStorage.removeItem(
    CLAVE_INICIO_RECORRIDO
  );

  await limpiarEspera();

  await limpiarIncidenteLocal();

  await limpiarColaGps();

}
