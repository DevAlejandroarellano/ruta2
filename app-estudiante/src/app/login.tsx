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
  ScrollView,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useState } from "react";

import {
  iniciarSesion,
  crearCuenta,
  iniciarSesionConGoogle,
  estadoGoogleSignIn,
} from "../servicios/auth.servicio";



const C = {
  brand: "#208AEF",
  brandDark: "#0b63b8",
  bg: "#eef2f7",
  card: "#ffffff",
  ink: "#12233b",
  inkSoft: "#5b6b80",
  inkFaint: "#8595a8",
  line: "#e2e8f1",
  campo: "#f4f7fb",
};



export default function Login(){


  const [modoRegistro, setModoRegistro] = useState(false);
  const [nombre, setNombre] = useState("");
  const [correo, setCorreo] = useState("");
  const [password, setPassword] = useState("");
  const [verPass, setVerPass] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [conectandoGoogle, setConectandoGoogle] = useState(false);


  async function entrarConGoogle(){

    // Proteccion contra doble toque (ademas del candado del
    // servicio): mientras Google autentica, el boton se apaga.
    if(conectandoGoogle || cargando){ return; }

    const estado = estadoGoogleSignIn();

    if(!estado.disponible){
      Alert.alert(
        "Google no disponible aquí",
        estado.motivo === "sin_config"
          ? "El inicio con Google aún no está configurado."
          : "El inicio con Google requiere la app instalada en el teléfono (no funciona dentro de Expo Go)."
      );
      return;
    }

    try{
      setConectandoGoogle(true);

      const resultado = await iniciarSesionConGoogle();

      if(resultado?.cancelado){
        // El estudiante cerro el selector: volver sin error.
        return;
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      // El guard de _layout redirige al mapa automáticamente

    }catch(error: any){
      Alert.alert(
        "No pudimos iniciar sesión",
        error?.message || "Intenta nuevamente."
      );
    }finally{
      setConectandoGoogle(false);
    }

  }



  async function enviar(){

    if(!correo || !password || (modoRegistro && !nombre)){
      Alert.alert("Faltan datos", "Completa todos los campos.");
      return;
    }

    if(modoRegistro && password.length < 6){
      Alert.alert("Contraseña muy corta", "Usa al menos 6 caracteres.");
      return;
    }

    try{
      setCargando(true);

      if(modoRegistro){
        await crearCuenta(nombre.trim(), correo.trim(), password);
      }else{
        await iniciarSesion(correo.trim(), password);
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      // El guard de _layout redirige al mapa automáticamente

    }catch(error: any){
      Alert.alert(
        modoRegistro ? "No se pudo registrar" : "No se pudo iniciar sesión",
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

        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >


          {/* Hero */}
          <View style={styles.logoWrap}>
            <Ionicons name="bus" size={42} color="#fff" />
          </View>

          <Text style={styles.titulo}>Ruta Durango</Text>
          <Text style={styles.subtitulo}>
            Viaja informado
          </Text>



          <View style={styles.card}>

            {/* Continuar con Google */}
            <Pressable
              onPress={entrarConGoogle}
              disabled={conectandoGoogle || cargando}
              style={({ pressed }) => [
                styles.botonGoogle,
                { opacity: pressed || conectandoGoogle || cargando ? 0.85 : 1 },
              ]}
            >
              {conectandoGoogle ? (
                <>
                  <ActivityIndicator color={C.ink} />
                  <Text style={styles.botonGoogleTexto}>Conectando…</Text>
                </>
              ) : (
                <>
                  <Ionicons name="logo-google" size={20} color="#DB4437" />
                  <Text style={styles.botonGoogleTexto}>
                    Continuar con Google
                  </Text>
                </>
              )}
            </Pressable>


            <View style={styles.separador}>
              <View style={styles.separadorLinea} />
              <Text style={styles.separadorTexto}>o con tu correo</Text>
              <View style={styles.separadorLinea} />
            </View>


            {/* Segmento login / registro */}
            <View style={styles.segmento}>
              <Pressable
                style={[styles.segBtn, !modoRegistro && styles.segBtnActivo]}
                onPress={() => setModoRegistro(false)}
              >
                <Text style={[styles.segTexto, !modoRegistro && styles.segTextoActivo]}>
                  Entrar
                </Text>
              </Pressable>
              <Pressable
                style={[styles.segBtn, modoRegistro && styles.segBtnActivo]}
                onPress={() => setModoRegistro(true)}
              >
                <Text style={[styles.segTexto, modoRegistro && styles.segTextoActivo]}>
                  Crear cuenta
                </Text>
              </Pressable>
            </View>


            {modoRegistro && (
              <>
                <Text style={styles.label}>Nombre</Text>
                <View style={styles.campo}>
                  <Ionicons name="person-outline" size={19} color={C.inkFaint} />
                  <TextInput
                    placeholder="Tu nombre"
                    placeholderTextColor={C.inkFaint}
                    value={nombre}
                    onChangeText={setNombre}
                    style={styles.input}
                    autoCapitalize="words"
                  />
                </View>
              </>
            )}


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
                <Ionicons name={verPass ? "eye-off-outline" : "eye-outline"} size={20} color={C.inkFaint} />
              </Pressable>
            </View>


            <Pressable
              onPress={enviar}
              disabled={cargando}
              style={({ pressed }) => [styles.boton, { opacity: pressed || cargando ? 0.9 : 1 }]}
            >
              {cargando ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Ionicons name={modoRegistro ? "person-add-outline" : "log-in-outline"} size={20} color="#fff" />
                  <Text style={styles.botonTexto}>
                    {modoRegistro ? "Crear cuenta" : "Iniciar sesión"}
                  </Text>
                </>
              )}
            </Pressable>


            <Pressable
              onPress={() => setModoRegistro((m) => !m)}
              style={styles.toggle}
              hitSlop={8}
            >
              <Text style={styles.toggleTexto}>
                {modoRegistro ? "¿Ya tienes cuenta? " : "¿No tienes cuenta? "}
                <Text style={styles.toggleLink}>
                  {modoRegistro ? "Inicia sesión" : "Regístrate"}
                </Text>
              </Text>
            </Pressable>

          </View>


          <Text style={styles.pie}>
            Transporte universitario · Durango
          </Text>


        </ScrollView>

      </KeyboardAvoidingView>

    </SafeAreaView>

  );

}



function traducirError(codigo?: string){
  switch(codigo){
    case "auth/invalid-email": return "El correo no es válido.";
    case "auth/email-already-in-use": return "Ese correo ya tiene una cuenta.";
    case "auth/weak-password": return "La contraseña es muy débil (mín. 6 caracteres).";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found": return "Correo o contraseña incorrectos.";
    case "auth/too-many-requests": return "Demasiados intentos. Espera un momento.";
    case "auth/network-request-failed": return "Sin conexión con el servidor.";
    default: return null;
  }
}



const styles = StyleSheet.create({

  safe: { flex: 1, backgroundColor: C.bg },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: "center", padding: 26 },

  logoWrap: {
    alignSelf: "center", width: 84, height: 84, borderRadius: 24,
    backgroundColor: C.brand, alignItems: "center", justifyContent: "center", marginBottom: 20,
    shadowColor: C.brand, shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 8,
  },
  titulo: { fontSize: 30, fontWeight: "800", color: C.ink, textAlign: "center", letterSpacing: -0.5 },
  subtitulo: { fontSize: 15, color: C.inkSoft, textAlign: "center", marginTop: 5, marginBottom: 26 },

  card: {
    backgroundColor: C.card, borderRadius: 22, padding: 22, borderWidth: 1, borderColor: C.line,
    shadowColor: "#000", shadowOpacity: 0.06, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 3,
  },

  segmento: {
    flexDirection: "row", backgroundColor: "#eef2f7", borderRadius: 12, padding: 4, marginBottom: 20,
  },
  segBtn: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: "center" },
  segBtnActivo: {
    backgroundColor: "#fff",
    shadowColor: "#000", shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2,
  },
  segTexto: { fontSize: 14, fontWeight: "700", color: C.inkSoft },
  segTextoActivo: { color: C.brand },

  label: { fontSize: 13, fontWeight: "700", color: C.inkSoft, marginBottom: 8 },
  campo: {
    flexDirection: "row", alignItems: "center", gap: 10,
    borderWidth: 1, borderColor: C.line, backgroundColor: C.campo,
    borderRadius: 12, paddingHorizontal: 14, marginBottom: 16,
  },
  input: { flex: 1, paddingVertical: 14, fontSize: 15, color: C.ink },

  boton: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9,
    backgroundColor: C.brand, borderRadius: 13, paddingVertical: 16, marginTop: 6,
  },
  botonTexto: { color: "#fff", fontSize: 16, fontWeight: "800", letterSpacing: 0.3 },

  botonGoogle: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10,
    backgroundColor: "#fff", borderRadius: 13, paddingVertical: 15,
    borderWidth: 1.5, borderColor: C.line,
  },
  botonGoogleTexto: { color: C.ink, fontSize: 16, fontWeight: "800", letterSpacing: 0.2 },

  separador: {
    flexDirection: "row", alignItems: "center", gap: 10, marginVertical: 16,
  },
  separadorLinea: { flex: 1, height: 1, backgroundColor: C.line },
  separadorTexto: { fontSize: 12, fontWeight: "700", color: C.inkFaint },

  toggle: { marginTop: 18, alignItems: "center" },
  toggleTexto: { fontSize: 14, color: C.inkSoft },
  toggleLink: { color: C.brand, fontWeight: "800" },

  pie: { textAlign: "center", color: C.inkFaint, fontSize: 12, marginTop: 26 },

});
