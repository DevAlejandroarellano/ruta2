// frontend/src/servicios/auth.servicio.js
//
// Responsabilidad única: obtener el token Firebase del usuario
// actualmente autenticado, en memoria (nunca en localStorage).


import { auth } from "../configuracion/firebase";



// ─────────────────────────────────────────
// Devuelve el token Firebase del usuario actual
// ─────────────────────────────────────────

export async function obtenerTokenActual() {

  const usuarioActual =
    auth.currentUser;


  if (!usuarioActual) {

    throw new Error(
      "No hay una sesión activa. Inicia sesión nuevamente."
    );

  }


  return usuarioActual.getIdToken();

}



// ─────────────────────────────────────────
// Devuelve el usuario Firebase actual (o null)
// ─────────────────────────────────────────

export function obtenerUsuarioActual() {

  return auth.currentUser;

}



// (La funcion temporal mostrarTokenFirebase fue eliminada en la
// Fase 6: imprimia el idToken completo en la consola del
// navegador — una fuga de credencial. Nunca registrar tokens.)