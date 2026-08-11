import {
  Stack,
  useRouter,
  useSegments,
} from "expo-router";

import {
  useEffect,
  useState,
} from "react";

import {
  View,
  ActivityIndicator,
  StyleSheet,
} from "react-native";

import {
  onAuthStateChanged,
} from "firebase/auth";

import {
  auth,
} from "../configuracion/firebase";

import {
  GpsProvider,
} from "../contexto/gps.contexto";


// Registra la tarea de ubicación en segundo plano.
// (El import por efecto secundario ejecuta TaskManager.defineTask)
import "../servicios/ubicacion.tarea";



export default function RootLayout(){


  const [usuario, setUsuario] =
    useState<any>(null);


  const [cargando, setCargando] =
    useState(true);


  const segmentos =
    useSegments();


  const router =
    useRouter();



  // Escuchar el estado de sesión de Firebase
  useEffect(() => {


    const cancelar =
      onAuthStateChanged(
        auth,
        (u) => {

          setUsuario(u);

          setCargando(false);

        }
      );


    return cancelar;


  }, []);



  // Redirigir según haya o no sesión
  useEffect(() => {


    if(cargando){

      return;

    }


    const enLogin =
      segmentos[0] === "login";


    if(!usuario && !enLogin){

      // Sin sesión → al login
      router.replace("/login");

    }else if(usuario && enLogin){

      // Con sesión pero en login → a inicio
      router.replace("/");

    }


  }, [
    usuario,
    cargando,
    segmentos,
  ]);



  // Pantalla de carga mientras Firebase decide
  if(cargando){

    return (

      <View style={styles.carga}>

        <ActivityIndicator size="large" />

      </View>

    );

  }



  return (

    <GpsProvider>

    <Stack>

      <Stack.Screen
        name="index"
        options={{
          headerShown: false,
        }}
      />

      <Stack.Screen
        name="login"
        options={{
          headerShown: false,
        }}
      />

      <Stack.Screen
        name="mapa"
        options={{
          headerShown: true,
          title: "Mapa de la ruta",
          headerTintColor: "#208AEF",
          headerStyle: {
            backgroundColor: "#ffffff",
          },
          headerTitleStyle: {
            color: "#12233b",
          },
        }}
      />

      <Stack.Screen
        name="progreso"
        options={{
          headerShown: true,
          title: "Progreso del recorrido",
          headerTintColor: "#208AEF",
          headerStyle: {
            backgroundColor: "#ffffff",
          },
          headerTitleStyle: {
            color: "#12233b",
          },
        }}
      />

      <Stack.Screen
        name="historial"
        options={{
          headerShown: true,
          title: "Mis recorridos",
          headerTintColor: "#208AEF",
          headerStyle: {
            backgroundColor: "#ffffff",
          },
          headerTitleStyle: {
            color: "#12233b",
          },
        }}
      />

    </Stack>

    </GpsProvider>

  );

}



const styles =
StyleSheet.create({

  carga: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },

});
