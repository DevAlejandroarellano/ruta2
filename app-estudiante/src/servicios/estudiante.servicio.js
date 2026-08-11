// src/servicios/estudiante.servicio.js
//
// Consumo de los endpoints PÚBLICOS del backend (sin login):
//
//   GET /api/rutas
//   GET /api/rutas/:id/paradas
//   GET /api/unidades
//   GET /api/gps/unidades/:id/ubicacion   → posición + conexión + espera
//   GET /api/unidades/:id/estimacion      → próxima parada + ETA


import {
  API_URL,
} from "../configuracion/api";

import {
  registrarHoraServidor,
} from "./tiempo.servicio";



async function pedir(ruta){

  // Timeout: una red colgada no debe congelar la app.
  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), 12000);

  let respuesta;

  try{
    respuesta = await fetch(`${API_URL}${ruta}`, {
      signal: controlador.signal,
    });
  }catch(e){
    throw new Error("Sin conexión con el servidor.");
  }finally{
    clearTimeout(temporizador);
  }

  if(!respuesta.ok){
    throw new Error("Error consultando el backend (" + ruta + ")");
  }

  const datos = await respuesta.json();

  // Sincroniza el reloj con la hora oficial del servidor.
  registrarHoraServidor(datos?.horaServidor);

  return datos;

}




// =========================================================
// RUTAS
// =========================================================

export async function obtenerRutas(){

  const datos = await pedir("/rutas");

  return Array.isArray(datos) ? datos : [];

}




// =========================================================
// PARADAS DE UNA RUTA (coordenadas normalizadas a número)
// =========================================================

export async function obtenerParadasDeRuta(rutaId){

  const datos = await pedir(`/rutas/${rutaId}/paradas`);

  return (Array.isArray(datos) ? datos : [])
    .filter((p) => p.latitud != null && p.longitud != null)
    .map((p) => ({
      id: p.id,
      nombre: p.nombre,
      orden: p.orden,
      latitud: Number(p.latitud),
      longitud: Number(p.longitud),
    }))
    // Orden garantizado en el cliente: la polyline y la
    // reconstruccion direccional dependen del campo "orden".
    .sort((a, b) => a.orden - b.orden);

}




// =========================================================
// UNIDADES (lista de ids conocidos)
// =========================================================

export async function obtenerUnidades(){

  const datos = await pedir("/unidades");

  return Array.isArray(datos) ? datos : [];

}




// =========================================================
// UBICACIÓN DE UNA UNIDAD
// { espera, unidad, ruta, conexion }
// =========================================================

export async function obtenerUbicacionUnidad(unidadId){

  return pedir(`/gps/unidades/${unidadId}/ubicacion`);

}




// =========================================================
// ESTIMACIÓN (próxima parada + ETA)
// =========================================================

export async function obtenerEstimacionUnidad(unidadId){

  return pedir(`/unidades/${unidadId}/estimacion`);

}
