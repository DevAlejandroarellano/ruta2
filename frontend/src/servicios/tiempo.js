// frontend/src/servicios/tiempo.js
//
// Sincronizacion de reloj con el servidor (misma logica validada
// en las apps moviles): offset = horaServidor - horaLocal.
// Todos los cronometros usan la hora corregida; el reloj local
// NUNCA es la fuente de verdad del horario.

let offsetMs = 0;

let ultimaSincronizacion = null;


export function registrarHoraServidor(horaServidorIso) {
  if (!horaServidorIso) { return; }

  const horaServidor = Date.parse(horaServidorIso);
  if (!Number.isFinite(horaServidor)) { return; }

  offsetMs = horaServidor - Date.now();
  ultimaSincronizacion = Date.now();
}


export function ahoraServidor() {
  return Date.now() + offsetMs;
}


// Milisegundos restantes hasta un instante del servidor (>= 0).
export function restanteHasta(horaIso) {
  if (!horaIso) { return 0; }

  const objetivo = Date.parse(horaIso);
  if (!Number.isFinite(objetivo)) { return 0; }

  return Math.max(0, objetivo - ahoraServidor());
}


export function haySincronizacion() {
  return ultimaSincronizacion !== null;
}
