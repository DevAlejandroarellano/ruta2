// src/servicios/auth.servicio.js


import {
  auth
} from "../configuracion/firebase";


import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "firebase/auth";




// ==========================================
// INICIAR SESIÓN
// ==========================================

export async function iniciarSesion(
  correo,
  password
){

  const resultado =
      await signInWithEmailAndPassword(
          auth,
          correo,
          password
      );


  return resultado.user;

}






// ==========================================
// ESPERAR ESTADO DE FIREBASE
// ==========================================

export function esperarSesion(){

  return new Promise((resolve)=>{


      const cancelar =
          onAuthStateChanged(
              auth,
              (usuario)=>{


                  cancelar();


                  resolve(usuario);


              }
          );


  });

}






// ==========================================
// USUARIO ACTUAL
// ==========================================

export function obtenerUsuarioActual(){


  return auth.currentUser;


}






// ==========================================
// TOKEN PARA BACKEND
//
// Por defecto usa el token en caché (Firebase lo renueva solo
// cuando está por expirar). Pasa "forzar = true" para forzar
// una renovación inmediata.
// ==========================================

export async function obtenerTokenActual(
  forzar = false
){


  // Ruta rapida: si Firebase ya tiene la sesion en memoria,
  // no se crea un listener por cada peticion (el GPS pide
  // token cada pocos segundos).
  const usuario =
      auth.currentUser ??
      await esperarSesion();



  if(!usuario){


      throw new Error(
          "No existe sesión Firebase"
      );


  }



  return await usuario.getIdToken(
      forzar
  );


}






// ==========================================
// CERRAR SESIÓN
// ==========================================

export async function cerrarSesion(){


  await signOut(auth);


}