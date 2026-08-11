import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Alert,
  Pressable,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";

import {
  SafeAreaView,
} from "react-native-safe-area-context";

import {
  StatusBar,
} from "expo-status-bar";

import {
  Ionicons,
} from "@expo/vector-icons";

import {
  useState,
} from "react";

import {
  iniciarSesion,
} from "../servicios/auth.servicio";



const C = {
  brand: "#208AEF",
  bg: "#eef2f7",
  card: "#ffffff",
  ink: "#12233b",
  inkSoft: "#5b6b80",
  inkFaint: "#8595a8",
  line: "#e2e8f1",
  campo: "#f4f7fb",
};



export default function Login(){


  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [verPass, setVerPass] = useState(false);
  const [cargando, setCargando] = useState(false);



  async function entrar(){

    if(!correo || !password){

      Alert.alert("Faltan datos", "Escribe tu correo y contraseña.");
      return;

    }

    try{

      setCargando(true);

      await iniciarSesion(correo.trim(), password);

      // El guard de _layout redirige a inicio automáticamente

    }catch(error: any){

      console.log(error);
      Alert.alert(
        "No se pudo iniciar sesión",
        traducirError(error?.code) || error.message
      );

    }finally{

      setCargando(false);

    }

  }



  return (

    <SafeAreaView style={styles.safe}>

      <StatusBar style="dark" />


      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >

        <View style={styles.contenido}>


          <View style={styles.logoWrap}>
            <Ionicons name="bus" size={40} color="#fff" />
          </View>


          <Text style={styles.titulo}>Ruta Durango</Text>
          <Text style={styles.subtitulo}>Acceso para choferes</Text>



          <View style={styles.card}>


            <Text style={styles.label}>Correo</Text>

            <View style={styles.campo}>

              <Ionicons name="mail-outline" size={19} color={C.inkFaint} />

              <TextInput
                placeholder="correo@ejemplo.com"
                placeholderTextColor={C.inkFaint}
                value={correo}
                onChangeText={setCorreo}
                style={styles.input}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />

            </View>


            <Text style={styles.label}>Contraseña</Text>

            <View style={styles.campo}>

              <Ionicons name="lock-closed-outline" size={19} color={C.inkFaint} />

              <TextInput
                placeholder="••••••••"
                placeholderTextColor={C.inkFaint}
                value={password}
                onChangeText={setPassword}
                style={styles.input}
                secureTextEntry={!verPass}
              />

              <Pressable onPress={() => setVerPass((v) => !v)} hitSlop={10}>
                <Ionicons
                  name={verPass ? "eye-off-outline" : "eye-outline"}
                  size={20}
                  color={C.inkFaint}
                />
              </Pressable>

            </View>


            <Pressable
              onPress={entrar}
              disabled={cargando}
              style={({ pressed }) => [
                styles.boton,
                { opacity: pressed || cargando ? 0.9 : 1 },
              ]}
            >

              {cargando ? (

                <ActivityIndicator color="#fff" />

              ) : (

                <>
                  <Ionicons name="log-in-outline" size={20} color="#fff" />
                  <Text style={styles.botonTexto}>Iniciar sesión</Text>
                </>

              )}

            </Pressable>


          </View>


        </View>

      </KeyboardAvoidingView>

    </SafeAreaView>

  );

}



function traducirError(codigo?: string){

  switch(codigo){

    case "auth/invalid-email":
      return "El correo no es válido.";

    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Correo o contraseña incorrectos.";

    case "auth/too-many-requests":
      return "Demasiados intentos. Espera un momento.";

    case "auth/network-request-failed":
      return "Sin conexión con el servidor.";

    default:
      return null;

  }

}



const styles = StyleSheet.create({

  safe: {
    flex: 1,
    backgroundColor: C.bg,
  },

  flex: {
    flex: 1,
  },

  contenido: {
    flex: 1,
    justifyContent: "center",
    padding: 26,
  },

  logoWrap: {
    alignSelf: "center",
    width: 80,
    height: 80,
    borderRadius: 22,
    backgroundColor: C.brand,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
    shadowColor: C.brand,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },

  titulo: {
    fontSize: 28,
    fontWeight: "800",
    color: C.ink,
    textAlign: "center",
    letterSpacing: -0.4,
  },

  subtitulo: {
    fontSize: 15,
    color: C.inkSoft,
    textAlign: "center",
    marginTop: 4,
    marginBottom: 28,
  },

  card: {
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: C.line,
  },

  label: {
    fontSize: 13,
    fontWeight: "700",
    color: C.inkSoft,
    marginBottom: 8,
  },

  campo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderColor: C.line,
    backgroundColor: C.campo,
    borderRadius: 12,
    paddingHorizontal: 14,
    marginBottom: 18,
  },

  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 15,
    color: C.ink,
  },

  boton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    backgroundColor: C.brand,
    borderRadius: 13,
    paddingVertical: 16,
    marginTop: 6,
  },

  botonTexto: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: 0.3,
  },

});
