// src/servicios/miParada.js
//
// Guarda la parada que el estudiante eligió seguir, para
// recordarla entre sesiones.


import AsyncStorage from "@react-native-async-storage/async-storage";


const CLAVE = "mi_parada";


export async function guardarMiParada(parada){
  await AsyncStorage.setItem(CLAVE, JSON.stringify(parada));
}


export async function obtenerMiParada(){
  const valor = await AsyncStorage.getItem(CLAVE);
  if(!valor){ return null; }
  try{
    return JSON.parse(valor);
  }catch{
    return null;
  }
}


export async function limpiarMiParada(){
  await AsyncStorage.removeItem(CLAVE);
}
