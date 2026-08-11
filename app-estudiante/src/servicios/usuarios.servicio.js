// src/servicios/usuarios.servicio.js
//
// Perfil del estudiante. Al llamar GET /api/usuarios/perfil el
// backend da de alta al usuario automáticamente (rol 'estudiante').

import { API_URL } from "../configuracion/api";
import { obtenerTokenActual } from "./auth.servicio";


export async function obtenerPerfil(){
  const token = await obtenerTokenActual();
  const r = await fetch(`${API_URL}/usuarios/perfil`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if(!r.ok){ throw new Error("No se pudo obtener el perfil"); }
  return r.json();
}
