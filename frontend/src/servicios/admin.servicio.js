// frontend/src/servicios/admin.servicio.js
//
// Operaciones del panel de administración (solo rol admin).
// Todas las peticiones van con el token Firebase.

import { API_URL } from "../configuracion/api";
import { obtenerTokenActual } from "./auth.servicio";


async function pedir(ruta, opciones = {}) {
  const token = await obtenerTokenActual();

  const respuesta = await fetch(`${API_URL}${ruta}`, {
    ...opciones,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(opciones.headers || {}),
    },
  });

  const datos = await respuesta.json().catch(() => ({}));

  if (!respuesta.ok) {
    throw new Error(datos.mensaje || "No se pudo completar la operación");
  }

  return datos;
}


// ── Usuarios ──────────────────────────────────
export const listarUsuarios = () =>
  pedir("/admin/usuarios");

export const cambiarRol = (uid, rol) =>
  pedir(`/admin/usuarios/${uid}/rol`, {
    method: "PUT",
    body: JSON.stringify({ rol }),
  });


// ── Unidades ──────────────────────────────────
export const listarUnidades = () =>
  pedir("/admin/unidades");

export const asignarChofer = (unidadId, choferUid) =>
  pedir(`/admin/unidades/${unidadId}/chofer`, {
    method: "PUT",
    body: JSON.stringify({ choferUid }),
  });


// ── Supervisión (solo lectura) ────────────────
export const listarJornadas = (estado) =>
  pedir(`/admin/jornadas${estado ? `?estado=${estado}` : ""}`);

export const listarRecorridos = ({ jornadaId, unidadId } = {}) => {
  const filtros = new URLSearchParams();
  if (jornadaId) { filtros.set("jornadaId", jornadaId); }
  if (unidadId) { filtros.set("unidadId", unidadId); }
  const query = filtros.toString();
  return pedir(`/admin/recorridos${query ? `?${query}` : ""}`);
};
