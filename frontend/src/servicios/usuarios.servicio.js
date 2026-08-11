// frontend/src/servicios/usuarios.servicio.js
//
// Perfil del usuario autenticado (incluye rol_usuario).

import { API_URL } from "../configuracion/api";
import { obtenerTokenActual } from "./auth.servicio";


export async function obtenerPerfil() {
  const token = await obtenerTokenActual();

  const respuesta = await fetch(`${API_URL}/usuarios/perfil`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!respuesta.ok) {
    throw new Error("No se pudo obtener el perfil");
  }

  return respuesta.json();
}
