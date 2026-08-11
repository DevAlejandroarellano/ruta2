// src/servicios/ubicacion.tarea.js
//
// Definición de la tarea de ubicación en SEGUNDO PLANO.
//
// Este archivo debe importarse una sola vez al arrancar la app
// (lo importa src/app/_layout.tsx) para que la tarea quede
// registrada en el nivel superior, como exige Expo.
//
// Cada vez que el sistema entrega nuevas ubicaciones (aunque la
// app esté minimizada o el teléfono con otra app abierta), esta
// tarea envía la más reciente al backend.


import * as TaskManager from "expo-task-manager";

import {
  TAREA_UBICACION,
  obtenerUnidadActiva,
  enviarUbicacion,
  encolarPuntoGps,
  vaciarColaGps,
} from "./gps.servicio";



TaskManager.defineTask(

  TAREA_UBICACION,

  async ({ data, error }) => {


    if(error){

      console.log(
        "Error en la tarea de ubicación:",
        error.message
      );

      return;

    }



    const locations =
      data?.locations;


    if(
      !locations ||
      locations.length === 0
    ){

      return;

    }



    // Saber a qué unidad pertenece este recorrido
    const unidadId =
      await obtenerUnidadActiva();


    if(!unidadId){

      // No hay recorrido activo; nada que enviar.
      return;

    }



    // Usar la ubicación más reciente del lote
    const ubicacion =
      locations[
        locations.length - 1
      ];



    try{

      // Reenviar pendientes en orden y luego el punto actual.
      await vaciarColaGps(unidadId);

      await enviarUbicacion(
        unidadId,
        ubicacion.coords
      );

    }catch(e){

      // Sin red: guardar el punto REAL para reenviarlo despues.
      // No cortamos el rastreo por un fallo puntual.
      if(e.esRed){

        await encolarPuntoGps(ubicacion.coords)
          .catch(() => {});

      }

      console.log(
        "No se pudo enviar la ubicación:",
        e.message
      );

    }

  }

);
