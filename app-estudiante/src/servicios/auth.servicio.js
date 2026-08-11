// src/servicios/auth.servicio.js

import { auth } from "../configuracion/firebase";

import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithCredential,
} from "firebase/auth";

import { GOOGLE_WEB_CLIENT_ID } from "../configuracion/google";


// =========================================================
// GOOGLE SIGN-IN (modulo NATIVO, solo development build/APK)
//
// La identidad la valida FIREBASE: Google solo entrega un
// idToken que se canjea con signInWithCredential. No se
// guardan access tokens ni contraseñas; la sesion resultante
// es la misma sesion Firebase de siempre (persistida por
// initializeAuth + AsyncStorage).
//
// En Expo Go el modulo nativo NO existe: la carga es perezosa
// y protegida, la app sigue funcionando y el boton avisa con
// honestidad que se necesita el build instalable.
// =========================================================

let moduloGoogle;   // undefined = sin intentar; null = no disponible

function cargarModuloGoogle(){

  if(moduloGoogle !== undefined){ return moduloGoogle; }

  try{
    // require dinamico: si el modulo nativo no esta (Expo Go),
    // el throw se captura y la app continua sin Google.
    moduloGoogle =
      require("@react-native-google-signin/google-signin");
  }catch{
    moduloGoogle = null;
  }

  return moduloGoogle;

}


// ¿Se puede ofrecer "Continuar con Google" en este entorno?
//   { disponible: boolean, motivo: "sin_modulo"|"sin_config"|null }
export function estadoGoogleSignIn(){

  if(!GOOGLE_WEB_CLIENT_ID){
    return { disponible: false, motivo: "sin_config" };
  }

  if(!cargarModuloGoogle()?.GoogleSignin){
    return { disponible: false, motivo: "sin_modulo" };
  }

  return { disponible: true, motivo: null };

}


// Candado anti doble toque: un segundo intento mientras Google
// esta abierto se ignora (no abre dos selectores de cuenta).
let googleEnCurso = false;

let googleConfigurado = false;


// Inicia sesion con Google.
// Devuelve: { usuario }            → exito (sesion Firebase lista)
//           { cancelado: true }    → el estudiante cerro el selector
// Lanza Error con mensaje ENTENDIBLE en cualquier otro caso
// (nunca tokens ni detalles tecnicos).
export async function iniciarSesionConGoogle(){

  const estado = estadoGoogleSignIn();

  if(!estado.disponible){
    throw new Error(
      estado.motivo === "sin_config"
        ? "El inicio con Google aún no está configurado."
        : "El inicio con Google requiere la app instalada (no Expo Go)."
    );
  }

  if(googleEnCurso){
    return { cancelado: true };
  }

  googleEnCurso = true;

  try{

    const { GoogleSignin, statusCodes } = cargarModuloGoogle();

    if(!googleConfigurado){
      GoogleSignin.configure({
        webClientId: GOOGLE_WEB_CLIENT_ID,
      });
      googleConfigurado = true;
    }

    await GoogleSignin.hasPlayServices({
      showPlayServicesUpdateDialog: true,
    });

    let respuesta;

    try{

      respuesta = await GoogleSignin.signIn();

    }catch(e){

      if(e?.code === statusCodes?.SIGN_IN_CANCELLED){
        return { cancelado: true };
      }

      throw new Error(
        "No pudimos iniciar sesión. Intenta nuevamente."
      );

    }

    // API v13+: { type: "success"|"cancelled", data }
    if(respuesta?.type === "cancelled"){
      return { cancelado: true };
    }

    const idToken =
      respuesta?.data?.idToken ??   // v13+
      respuesta?.idToken ??         // API previa
      null;

    if(!idToken){
      throw new Error(
        "No pudimos iniciar sesión. Intenta nuevamente."
      );
    }

    // FIREBASE valida la identidad (fuente de verdad).
    const credencial = GoogleAuthProvider.credential(idToken);

    const resultado = await signInWithCredential(auth, credencial);

    return { usuario: resultado.user };

  }catch(e){

    // Mensajes ya entendibles pasan tal cual; cualquier otro
    // error tecnico se traduce (sin imprimir tokens/detalles).
    if(
      e?.message === "No pudimos iniciar sesión. Intenta nuevamente." ||
      e?.message === "El inicio con Google aún no está configurado." ||
      e?.message === "El inicio con Google requiere la app instalada (no Expo Go)."
    ){
      throw e;
    }

    throw new Error(
      "No pudimos iniciar sesión. Intenta nuevamente."
    );

  }finally{

    googleEnCurso = false;

  }

}



// Iniciar sesión
export async function iniciarSesion(correo, password){
  const r = await signInWithEmailAndPassword(auth, correo, password);
  return r.user;
}


// Crear cuenta (registro)
export async function crearCuenta(nombre, correo, password){
  const r = await createUserWithEmailAndPassword(auth, correo, password);
  if(nombre){
    try{ await updateProfile(r.user, { displayName: nombre }); }catch{}
  }
  return r.user;
}


// Esperar el estado de sesión (una vez)
export function esperarSesion(){
  return new Promise((resolve) => {
    const cancelar = onAuthStateChanged(auth, (usuario) => {
      cancelar();
      resolve(usuario);
    });
  });
}


// Usuario actual
export function obtenerUsuarioActual(){
  return auth.currentUser;
}


// Token para el backend
export async function obtenerTokenActual(forzar = false){
  const usuario = await esperarSesion();
  if(!usuario){ throw new Error("No existe sesión Firebase"); }
  return usuario.getIdToken(forzar);
}


// Cerrar sesión (Firebase y, si aplica, tambien Google para que
// el selector de cuenta vuelva a aparecer la proxima vez).
export async function cerrarSesion(){

  const modulo = cargarModuloGoogle();

  if(modulo?.GoogleSignin && googleConfigurado){
    await modulo.GoogleSignin.signOut().catch(() => {});
  }

  await signOut(auth);

}
