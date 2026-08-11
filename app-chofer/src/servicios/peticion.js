// src/servicios/peticion.js
//
// Peticiones autenticadas al backend con:
//   - timeout (AbortController): una red colgada no bloquea la app
//   - reintento automatico ante 401 con token renovado a la fuerza
//   - errores legibles ({error}/{mensaje} del backend)
//   - registro automatico de horaServidor (offset de reloj)


import { obtenerTokenActual } from "./auth.servicio";

import { API_URL } from "../configuracion/api";

import { registrarHoraServidor } from "./tiempo.servicio";


const TIMEOUT_MS = 12000;


async function ejecutar(ruta, opciones, token){

  const controlador = new AbortController();

  const temporizador = setTimeout(
    () => controlador.abort(),
    opciones.timeoutMs ?? TIMEOUT_MS
  );

  try{

    return await fetch(`${API_URL}${ruta}`, {
      method: opciones.metodo ?? "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body:
        opciones.body !== undefined
          ? JSON.stringify(opciones.body)
          : undefined,
      signal: controlador.signal,
    });

  }finally{

    clearTimeout(temporizador);

  }

}


// Peticion autenticada. Devuelve el JSON del backend o lanza un
// Error con mensaje entendible para el chofer.
export async function pedirAutenticado(
  ruta,
  opciones = {}
){

  let token = await obtenerTokenActual();

  let respuesta;

  try{

    respuesta = await ejecutar(ruta, opciones, token);

    // Token expirado: renovar UNA vez y reintentar.
    if(respuesta.status === 401){

      token = await obtenerTokenActual(true);

      respuesta = await ejecutar(ruta, opciones, token);

    }

  }catch(e){

    if(e.name === "AbortError"){
      throw new Error(
        "El servidor tarda en responder. Revisa tu conexion."
      );
    }

    throw new Error(
      "Sin conexion con el servidor. Revisa tu internet."
    );

  }


  const datos = await respuesta.json().catch(() => ({}));

  // Mantener el reloj sincronizado con cada respuesta.
  registrarHoraServidor(datos.horaServidor);

  if(!respuesta.ok){

    const error = new Error(
      datos.error ||
      datos.mensaje ||
      "Ocurrio un error inesperado."
    );

    error.codigoHttp = respuesta.status;
    error.codigo = datos.codigo ?? null;

    throw error;

  }

  return datos;

}
