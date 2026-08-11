// src/configuracion/google.js
//
// Google Sign-In (via Firebase Authentication).
//
// GOOGLE_WEB_CLIENT_ID: el "Web client ID" del proyecto Firebase
// ruta-durango. NO es un secreto (es un identificador publico,
// como el apiKey de firebase.js), pero debe ser el REAL:
//
//   Firebase Console → Authentication → Sign-in method →
//   Google → (habilitar) → "Web SDK configuration" →
//   copiar "Web client ID" (termina en
//   .apps.googleusercontent.com) y pegarlo aqui.
//
// Mientras este vacio, el boton "Continuar con Google" avisa que
// falta configuracion en lugar de fingir un login.
//
// IMPORTANTE: el "Web client secret" que aparece junto al ID
// NO se usa y NO debe copiarse a la app ni al repositorio.

export const GOOGLE_WEB_CLIENT_ID =
  "926695282668-g0qbgebt22olomjven73if2lt6hn7ui6.apps.googleusercontent.com";
