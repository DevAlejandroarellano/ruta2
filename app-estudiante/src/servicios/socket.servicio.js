// src/servicios/socket.servicio.js
//
// Conexion Socket.IO del ESTUDIANTE (solo consulta).
//
// - Conexion ANONIMA: las rooms de ruta son informacion publica
//   (la misma que el REST publico); el backend no exige token
//   para ellas, asi que no se piden credenciales de mas.
// - Se suscribe a ruta:<rutaId> por cada ruta visible.
// - En cada reconexion se RE-SUSCRIBE automaticamente y avisa
//   para que la app recupere el estado por REST (los eventos
//   perdidos durante la desconexion NO se asumen recibidos).


import { io } from "socket.io-client";

import { API_URL } from "../configuracion/api";

import { registrarHoraServidor } from "./tiempo.servicio";


// http://<host>:3000/api → http://<host>:3000
const URL_SOCKET = API_URL.replace(/\/api\/?$/, "");


// Eventos publicos que consume el estudiante.
const EVENTOS = [
  "salida:programada",
  "salida:actualizada",
  "salida:cancelada",
  "viaje:iniciado",
  "unidad:ubicacion",
  "parada:alcanzada",
  "viaje:en_destino",
  "viaje:finalizado",
  "jornada:finalizada",
];


let socket = null;

let rutasSuscritas = new Set();


function suscribir(rutaId){

  if(!socket){ return; }

  socket.emit("suscribir:ruta", { rutaId }, (ack) => {
    registrarHoraServidor(ack?.horaServidor);
  });

}


// Conecta y se suscribe a las rutas indicadas.
//   alEvento(nombre, datos)
//   alCambiarConexion(conectado)
export function conectarSocketEstudiante(
  rutaIds,
  alEvento,
  alCambiarConexion
){

  desconectarSocket();

  rutasSuscritas = new Set(
    (rutaIds || []).filter((id) => Number.isInteger(id) && id > 0)
  );

  socket = io(URL_SOCKET, {
    // polling como respaldo (hallazgo I22): en redes escolares
    // con proxy el WebSocket puede no negociar.
    transports: ["websocket", "polling"],
  });


  socket.on("connect", () => {

    // Reconexion incluida: SIEMPRE re-suscribirse.
    rutasSuscritas.forEach(suscribir);

    alCambiarConexion?.(true);

  });

  socket.on("disconnect", () => {
    alCambiarConexion?.(false);
  });

  socket.on("connect_error", () => {
    alCambiarConexion?.(false);
  });


  for(const nombre of EVENTOS){

    socket.on(nombre, (datos) => {

      registrarHoraServidor(datos?.horaServidor);

      alEvento?.(nombre, datos);

    });

  }

  return socket;

}


// Cambia el conjunto de rutas suscritas (idempotente).
export function actualizarSuscripciones(rutaIds){

  const nuevas = new Set(
    (rutaIds || []).filter((id) => Number.isInteger(id) && id > 0)
  );

  if(socket?.connected){

    nuevas.forEach((id) => {
      if(!rutasSuscritas.has(id)){ suscribir(id); }
    });

    rutasSuscritas.forEach((id) => {
      if(!nuevas.has(id)){
        socket.emit("desuscribir:ruta", { rutaId: id });
      }
    });

  }

  rutasSuscritas = nuevas;

}


export function socketConectado(){

  return Boolean(socket?.connected);

}


export function desconectarSocket(){

  if(socket){
    socket.removeAllListeners();
    socket.close();
    socket = null;
  }

  rutasSuscritas = new Set();

}
