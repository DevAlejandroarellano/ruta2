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

import { onAuthStateChanged } from "firebase/auth";

import { auth } from "../configuracion/firebase";



export default function RootLayout(){


  const [usuario, setUsuario] = useState<any>(null);
  const [cargando, setCargando] = useState(true);

  const segmentos = useSegments();
  const router = useRouter();


  useEffect(() => {
    const cancelar = onAuthStateChanged(auth, (u) => {
      setUsuario(u);
      setCargando(false);
    });
    return cancelar;
  }, []);


  useEffect(() => {
    if(cargando){ return; }

    const enLogin = segmentos[0] === "login";

    if(!usuario && !enLogin){
      router.replace("/login");
    }else if(usuario && enLogin){
      router.replace("/");
    }
  }, [usuario, cargando, segmentos]);


  if(cargando){
    return (
      <View style={styles.carga}>
        <ActivityIndicator size="large" color="#208AEF" />
      </View>
    );
  }


  return (
    <Stack>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="login" options={{ headerShown: false }} />
    </Stack>
  );

}


const styles = StyleSheet.create({
  carga: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#eef2f7" },
});
