// src/configuracion/api.js
//
// URL base del backend Express.
//
// PRODUCCIÓN (APK independiente): si EXPO_PUBLIC_API_URL está
// definida (archivo .env local o variable de entorno de EAS),
// se usa SIEMPRE esa URL — https, sin IPs privadas ni puerto
// local. Backend público:
//   https://ruta-durango.onrender.com/api
//
// DESARROLLO (Expo Go / dev client con Metro): sin la variable,
// se AUTO-DETECTA la IP del host de Metro (el backend corre en
// la misma computadora); IP_MANUAL queda como último respaldo.


import Constants from "expo-constants";


// URL de producción (inyectada por Expo en el bundle cuando la
// variable existe al momento de compilar).
const URL_PRODUCCION =
  (process.env.EXPO_PUBLIC_API_URL ?? "").trim();


// Respaldo manual (solo desarrollo, si falla la detección)
const IP_MANUAL = "192.168.4.100";

const PUERTO_BACKEND = 3000;



function derivarHost(){

  const candidatos = [
    Constants.expoConfig?.hostUri,
    // @ts-ignore - propiedades presentes en Expo Go
    Constants.expoGoConfig?.debuggerHost,
    // @ts-ignore
    Constants.manifest2?.extra?.expoGo?.debuggerHost,
    // @ts-ignore
    Constants.manifest?.debuggerHost,
  ];

  for(const c of candidatos){
    if(c && typeof c === "string"){
      const host = c
        .split("://").pop()
        .split(":")[0]
        .split("/")[0];
      if(host && host !== "localhost" && host !== "127.0.0.1"){
        return host;
      }
    }
  }

  return null;

}


const host = derivarHost() || IP_MANUAL;


// Producción SIEMPRE gana; el fallback local es solo desarrollo.
export const API_URL =
  URL_PRODUCCION ||
  `http://${host}:${PUERTO_BACKEND}/api`;
