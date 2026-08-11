// app-chofer/src/servicios/chofer.servicio.js
//
// API del chofer (modelo de jornadas y salidas programadas).
// Toda la identidad viaja en el token; el backend es la unica
// fuente de verdad de estados y horas.


import { pedirAutenticado } from "./peticion";


// =========================================================
// UNIDAD ASIGNADA
// GET /api/chofer/unidad
// =========================================================

export function obtenerUnidadAsignada(){

  return pedirAutenticado("/chofer/unidad");

}


// =========================================================
// JORNADAS
// =========================================================

// POST /api/jornadas/iniciar
export function iniciarJornada(){

  return pedirAutenticado("/jornadas/iniciar", {
    metodo: "POST",
  });

}


// GET /api/jornadas/activa  →  { jornada|null, recorrido|null }
export function obtenerJornadaActiva(){

  return pedirAutenticado("/jornadas/activa");

}


// POST /api/jornadas/:id/finalizar
export function finalizarJornada(jornadaId){

  return pedirAutenticado(
    `/jornadas/${jornadaId}/finalizar`,
    { metodo: "POST" }
  );

}


// =========================================================
// RECORRIDO ACTUAL (estado oficial del backend)
// GET /api/chofer/recorrido  →  { recorrido|null }
// =========================================================

export function obtenerRecorridoActual(){

  return pedirAutenticado("/chofer/recorrido");

}


// =========================================================
// SALIDA PROGRAMADA
// =========================================================

// POST /api/chofer/salida  { minutos, origenParadaId? }
// El backend guarda la hora ABSOLUTA (horaProgramadaSalida).
// origenParadaId: number | null (null = usar el destino del
// viaje anterior como origen, lo decide el backend).
export function programarSalida(minutos, origenParadaId){

  const origen = origenParadaId ?? null;

  return pedirAutenticado("/chofer/salida", {
    metodo: "POST",
    body: {
      minutos,
      ...(origen ? { origenParadaId: origen } : {}),
    },
  });

}


// PUT /api/chofer/salida  { minutos }  (mismo viaje, nueva hora)
export function cambiarSalida(minutos){

  return pedirAutenticado("/chofer/salida", {
    metodo: "PUT",
    body: { minutos },
  });

}


// DELETE /api/chofer/salida
export function cancelarSalidaProgramada(){

  return pedirAutenticado("/chofer/salida", {
    metodo: "DELETE",
  });

}


// POST /api/chofer/salir  (salir antes de la hora programada)
export function salirAhora(){

  return pedirAutenticado("/chofer/salir", {
    metodo: "POST",
  });

}


// POST /api/chofer/recorrido/finalizar (la jornada sigue activa)
export function finalizarRecorridoActual(){

  return pedirAutenticado("/chofer/recorrido/finalizar", {
    metodo: "POST",
  });

}


// =========================================================
// HISTORIAL
// GET /api/chofer/historial
// =========================================================

export async function obtenerHistorial(){

  const datos = await pedirAutenticado("/chofer/historial");

  return Array.isArray(datos) ? datos : [];

}


// =========================================================
// INCIDENTES
// =========================================================

// POST /api/chofer/incidente  { tipo, mensaje }
export function reportarIncidente(tipo, mensaje){

  return pedirAutenticado("/chofer/incidente", {
    metodo: "POST",
    body: { tipo, mensaje },
  });

}


// DELETE /api/chofer/incidente
export function limpiarIncidente(){

  return pedirAutenticado("/chofer/incidente", {
    metodo: "DELETE",
  });

}
