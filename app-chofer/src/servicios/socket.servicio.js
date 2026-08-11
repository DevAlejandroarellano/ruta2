// src/servicios/socket.servicio.js
//
// Conexion Socket.IO del chofer.
//
// El servidor une automaticamente el socket a la room privada
// chofer:<uid> a partir del token verificado, asi que la app
// recibe sus eventos sin suscribirse a nada.
//
// El socket es una CAPA ADICIONAL: si se cae, la app sigue
// funcionando con REST (polling ligero de respaldo en la UI).


import { io } from "socket.io-client";

import { API_URL } from "../configuracion/api";

import { obtenerTokenActual } from "./auth.servicio";

import { registrarHoraServidor } from "./tiempo.servicio";


// http://<host>:3000/api  →  http://<host>:3000
const URL_SOCKET = API_URL.replace(/\/api\/?$/, "");


// Eventos del backend que le interesan al chofer.
const EVENTOS = [
  "salida:programada",
  "salida:actualizada",
  "salida:cancelada",
  "viaje:iniciado",
  "viaje:en_destino",
  "viaje:finalizado",
  "jornada:finalizada",
  "parada:alcanzada",
];


let socket = null;


// Conecta (o reconecta) el socket autenticado.
//   alEvento(nombre, datos)  → eventos del dominio
//   alCambiarConexion(conectado: boolean)
export async function conectarSocket(
  alEvento,
  alCambiarConexion
){

  await desconectarSocket();

  const token = await obtenerTokenActual();

  socket = io(URL_SOCKET, {
    // polling como respaldo (hallazgo I22): en redes escolares
    // con proxy el WebSocket puede no negociar.
    transports: ["websocket", "polling"],
    auth: { token },
  });


  socket.on("connect", () => {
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

      // Cada evento trae horaServidor: reloj siempre al dia.
      registrarHoraServidor(datos?.horaServidor);

      alEvento?.(nombre, datos);

    });

  }

  return socket;

}


export function socketConectado(){

  return Boolean(socket?.connected);

}


export async function desconectarSocket(){

  if(socket){

    socket.removeAllListeners();

    socket.close();

    socket = null;

  }

}
