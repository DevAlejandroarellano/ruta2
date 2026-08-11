// src/servicios/tiempo.servicio.js
//
// Sincronizacion de reloj con el servidor.
//
// El backend incluye "horaServidor" en todas sus respuestas y
// eventos. Aqui se calcula y se mantiene el desfase:
//
//   offset = horaServidor - horaLocalDelTelefono
//
// Todos los cronometros de la app usan ahoraServidor() en lugar
// de Date.now(): asi el chofer y los estudiantes ven EXACTAMENTE
// la misma cuenta regresiva, aunque el reloj del telefono este
// mal ajustado. La fuente de verdad siempre es el servidor.


let offsetMs = 0;

let ultimaSincronizacion = null;


// Registra la hora oficial recibida del backend (ISO 8601).
export function registrarHoraServidor(horaServidorIso){

  if(!horaServidorIso){ return; }

  const horaServidor = Date.parse(horaServidorIso);

  if(!Number.isFinite(horaServidor)){ return; }

  offsetMs = horaServidor - Date.now();

  ultimaSincronizacion = Date.now();

}


// Hora actual segun el SERVIDOR (ms epoch).
export function ahoraServidor(){

  return Date.now() + offsetMs;

}


// Milisegundos restantes hasta un instante del servidor (ISO).
// Nunca negativo.
export function restanteHasta(horaIso){

  if(!horaIso){ return 0; }

  const objetivo = Date.parse(horaIso);

  if(!Number.isFinite(objetivo)){ return 0; }

  return Math.max(0, objetivo - ahoraServidor());

}


// Milisegundos transcurridos desde un instante del servidor (ISO).
export function transcurridoDesde(horaIso){

  if(!horaIso){ return 0; }

  const inicio = Date.parse(horaIso);

  if(!Number.isFinite(inicio)){ return 0; }

  return Math.max(0, ahoraServidor() - inicio);

}


export function haySincronizacion(){

  return ultimaSincronizacion !== null;

}
