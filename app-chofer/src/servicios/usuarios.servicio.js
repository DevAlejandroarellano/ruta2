// app-chofer/src/servicios/usuarios.servicio.js
//
// Perfil del usuario (para validar el rol). El backend crea el
// usuario si no existe (rol 'estudiante' por defecto).

import { API_URL } from "../configuracion/api";
import { obtenerTokenActual } from "./auth.servicio";
import { registrarHoraServidor } from "./tiempo.servicio";


export async function obtenerPerfil(){
  const token = await obtenerTokenActual();

  // Timeout (hallazgo I12): es la PRIMERA llamada del arranque;
  // sin el, un WiFi colgado dejaba la app en "Consultando..."
  // para siempre.
  const controlador = new AbortController();
  const temporizador = setTimeout(() => controlador.abort(), 12000);

  let r;
  try{
    r = await fetch(`${API_URL}/usuarios/perfil`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controlador.signal,
    });
  }catch(e){
    throw new Error("Sin conexión con el servidor. Revisa tu internet.");
  }finally{
    clearTimeout(temporizador);
  }

  if(!r.ok){ throw new Error("No se pudo obtener el perfil"); }

  const datos = await r.json();

  // El perfil ahora trae horaServidor: sincronizar el reloj
  // desde la primera respuesta del arranque (hallazgo I20).
  registrarHoraServidor(datos?.horaServidor);

  return datos;
}
