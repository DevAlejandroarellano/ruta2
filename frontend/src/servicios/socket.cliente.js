// frontend/src/servicios/socket.cliente.js
//
// Conexion Socket.IO del panel web (supervision).
// Rooms publicas ruta:<id> — misma informacion que el REST
// publico. En cada reconexion se RE-SUSCRIBE y se avisa para
// recuperar el estado por REST (los eventos perdidos durante
// la desconexion nunca se asumen recibidos).

import { io } from "socket.io-client";

import { API_URL } from "../configuracion/api";

import { registrarHoraServidor } from "./tiempo";


// http://<host>:3000/api → http://<host>:3000
const URL_SOCKET = API_URL.replace(/\/api\/?$/, "");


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


function suscribir(rutaId) {
  if (!socket) { return; }

  socket.emit("suscribir:ruta", { rutaId }, (ack) => {
    registrarHoraServidor(ack?.horaServidor);
  });
}


export function conectarSocketMonitor(rutaIds, alEvento, alCambiarConexion) {
  desconectarSocket();

  rutasSuscritas = new Set(
    (rutaIds || []).filter((id) => Number.isInteger(id) && id > 0)
  );

  socket = io(URL_SOCKET, { transports: ["websocket"] });

  socket.on("connect", () => {
    // Reconexion incluida: SIEMPRE re-suscribirse.
    rutasSuscritas.forEach(suscribir);
    alCambiarConexion?.(true);
  });

  socket.on("disconnect", () => alCambiarConexion?.(false));
  socket.on("connect_error", () => alCambiarConexion?.(false));

  for (const nombre of EVENTOS) {
    socket.on(nombre, (datos) => {
      registrarHoraServidor(datos?.horaServidor);
      alEvento?.(nombre, datos);
    });
  }

  return socket;
}


export function socketConectado() {
  return Boolean(socket?.connected);
}


export function desconectarSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.close();
    socket = null;
  }
  rutasSuscritas = new Set();
}
