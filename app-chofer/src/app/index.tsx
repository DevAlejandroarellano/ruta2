// Pantalla principal del chofer.
//
// Maquina de estados (el BACKEND es la unica fuente de verdad;
// esta pantalla solo la refleja):
//
//   SIN JORNADA
//     → INICIAR JORNADA
//   JORNADA ACTIVA sin viaje
//     → elegir ORIGEN (extremo real de la ruta) → programar salida
//   ESPERANDO SALIDA
//     → cuenta regresiva sincronizada (hora ABSOLUTA del servidor)
//     → cambiar / cancelar / salir ahora
//   EN RUTA
//     → GPS real, proxima parada, incidentes
//   EN DESTINO
//     → programar REGRESO (direccion inversa) o finalizar
//   FINALIZAR JORNADA
//
// La transicion ESPERANDO SALIDA → EN RUTA la decide el backend
// (por hora vencida o "salir ahora"); aqui solo se muestra.

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Alert,
  AppState,
  Pressable,
  ScrollView,
  Animated,
  Easing,
  Modal,
  TextInput,
} from "react-native";

import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import NetInfo from "@react-native-community/netinfo";

import {
  activateKeepAwakeAsync,
  deactivateKeepAwake,
} from "expo-keep-awake";

import {
  obtenerUsuarioActual,
  cerrarSesion,
} from "../servicios/auth.servicio";

import { obtenerPerfil } from "../servicios/usuarios.servicio";

import {
  obtenerUnidadAsignada,
  iniciarJornada,
  obtenerJornadaActiva,
  finalizarJornada,
  programarSalida,
  cambiarSalida,
  cancelarSalidaProgramada,
  salirAhora,
  finalizarRecorridoActual,
  reportarIncidente,
  limpiarIncidente,
} from "../servicios/chofer.servicio";

import {
  obtenerParadasDeRuta,
} from "../servicios/rutas.servicio";

import {
  iniciarRastreoGPS,
  detenerRastreoGPS,
  ES_EXPO_GO,
} from "../servicios/gps.servicio";

import {
  conectarSocket,
  desconectarSocket,
  socketConectado,
} from "../servicios/socket.servicio";

import {
  useCountdown,
  useTranscurrido,
} from "../hooks/useCountdown";

import { useGps } from "../contexto/gps.contexto";



// =========================================================
// PALETA
// =========================================================

const C = {
  brand: "#208AEF",
  brandDark: "#0b63b8",
  brandWash: "#e4f0fd",
  bg: "#eef2f7",
  card: "#ffffff",
  ink: "#12233b",
  inkSoft: "#5b6b80",
  inkFaint: "#8595a8",
  line: "#e7edf4",
  ok: "#1f9d57",
  okWash: "#e5f5ec",
  danger: "#d1382c",
  dangerWash: "#fbeae8",
  amber: "#d98a12",
  amberWash: "#fbf3e2",
};


// Opciones de salida aprobadas
const OPCIONES_MINUTOS = [2, 5, 10, 15, 20, 30];



// =========================================================
// FORMATO
// =========================================================

function formatearMs(ms: number){
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const dos = (n: number) => String(n).padStart(2, "0");
  if(h > 0){ return dos(h) + ":" + dos(m) + ":" + dos(s); }
  return dos(m) + ":" + dos(s);
}

function formatearDistancia(metros: number | null){
  if(metros == null){ return "—"; }
  if(metros >= 1000){ return (metros / 1000).toFixed(1) + " km"; }
  return Math.round(metros) + " m";
}

function calidadPrecision(p: number | null){
  if(p == null){ return { texto: "buscando", color: C.inkFaint }; }
  if(p <= 15){ return { texto: "excelente", color: C.ok }; }
  if(p <= 40){ return { texto: "buena", color: C.amber }; }
  return { texto: "débil", color: C.danger };
}


const TIPOS_INCIDENTE: { clave: string; label: string; icono: any }[] = [
  { clave: "averia", label: "Avería mecánica", icono: "construct" },
  { clave: "trafico", label: "Tráfico pesado", icono: "car" },
  { clave: "bloqueo", label: "Bloqueo / desvío", icono: "warning" },
  { clave: "otro", label: "Otro", icono: "alert-circle" },
];

function labelIncidente(clave: string | null){
  const t = TIPOS_INCIDENTE.find((x) => x.clave === clave);
  return t ? t.label : "Incidente";
}



// =========================================================
// PUNTO PULSANTE "EN VIVO"
// =========================================================

function PuntoVivo({ color }: { color: string }){

  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.timing(t, {
        toValue: 1, duration: 1600, easing: Easing.out(Easing.ease), useNativeDriver: true,
      })
    );
    anim.start();
    return () => anim.stop();
  }, [t]);

  const scale = t.interpolate({ inputRange: [0, 1], outputRange: [1, 2.8] });
  const opacity = t.interpolate({ inputRange: [0, 1], outputRange: [0.5, 0] });

  return (
    <View style={styles.vivoWrap}>
      <Animated.View style={[styles.vivoAnillo, { backgroundColor: color, transform: [{ scale }], opacity }]} />
      <View style={[styles.vivoNucleo, { backgroundColor: color }]} />
    </View>
  );

}



type Recorrido = {
  recorridoId: number;
  estado: string;
  direccion: "ida" | "regreso" | null;
  origen: { id: number; nombre: string | null } | null;
  destino: { id: number; nombre: string | null } | null;
  horaProgramadaSalida: string | null;
  horaInicioReal: string | null;
};

type Jornada = {
  jornadaId: number;
  estado: string;
  inicio: string;
};

type Parada = {
  id: number;
  nombre: string;
  orden: number;
};



export default function Index(){


  const {
    info: gps,
    actualizar: manejarEventoGps,
    reiniciar: reiniciarGps,
  } = useGps();


  const [unidad, setUnidad] = useState<any>(null);
  const [nombreChofer, setNombreChofer] = useState("");
  const [estadoCarga, setEstadoCarga] = useState("Cargando información...");
  const [cargando, setCargando] = useState(false);

  // Estado OFICIAL (espejo del backend)
  const [jornada, setJornada] = useState<Jornada | null>(null);
  const [recorrido, setRecorrido] = useState<Recorrido | null>(null);

  // Extremos reales de la ruta (para elegir origen)
  const [extremos, setExtremos] =
    useState<{ primera: Parada; ultima: Parada } | null>(null);

  // Conectividad
  const [hayInternet, setHayInternet] = useState(true);
  const [socketOk, setSocketOk] = useState(false);
  const [pendientesGps, setPendientesGps] = useState(0);

  // Cronometros sincronizados (valor en ESTADO: render puro,
  // seguro para el React Compiler — correccion del contador
  // congelado). Solo representan; el backend decide estados.
  const restanteSalida = useCountdown(
    recorrido?.estado === "esperando_salida"
      ? recorrido?.horaProgramadaSalida ?? null
      : null
  );

  const transcurridoViaje = useTranscurrido(
    recorrido?.estado === "en_ruta"
      ? recorrido?.horaInicioReal ?? null
      : null
  );

  // Aviso emergente
  const [aviso, setAviso] =
    useState<{ titulo: string; detalle: string; icono: any; color: string } | null>(null);
  const animAviso = useRef(new Animated.Value(0)).current;
  const avisoTimer = useRef<any>(null);

  // Modales
  const [modalMinutos, setModalMinutos] =
    useState<{ modo: "programar" | "cambiar"; origenId: number | null } | null>(null);
  const [procesandoSalida, setProcesandoSalida] = useState(false);

  const [modalIncidente, setModalIncidente] = useState(false);
  const [incidente, setIncidente] =
    useState<{ tipo: string; mensaje: string | null } | null>(null);
  const [tipoSel, setTipoSel] = useState<string | null>(null);
  const [notaIncidente, setNotaIncidente] = useState("");
  const [procesandoIncidente, setProcesandoIncidente] = useState(false);

  const rastreoActivoRef = useRef(false);
  const resincronizandoRef = useRef(false);




  // =======================================================
  // RASTREO GPS (activo mientras exista un viaje abierto)
  // =======================================================

  const alEventoGps = useCallback((ev: any) => {

    manejarEventoGps(ev);

    if(ev.tipo === "sin_conexion"){
      setPendientesGps(ev.pendientes ?? 0);
      return;
    }

    if(ev.tipo === "enviado"){

      setPendientesGps(0);

      // Estado OFICIAL devuelto con el ping: si difiere del
      // que muestra la UI, resincronizar (p.ej. el backend
      // paso el viaje a en_ruta o en_destino).
      if(ev.recorrido){
        setRecorrido((actual) => {
          if(actual && actual.estado !== ev.recorrido.estado){
            resincronizar();
          }
          return actual;
        });
      }
      return;
    }

    if(ev.tipo === "rechazado"){
      // El backend no acepto el GPS (viaje cerrado, permisos...):
      // recuperar el estado real.
      resincronizar();
    }

  }, []);


  async function asegurarRastreo(unidadId: number){
    if(rastreoActivoRef.current){ return; }
    await iniciarRastreoGPS(unidadId, alEventoGps);
    rastreoActivoRef.current = true;
  }

  async function detenerRastreo(){
    if(!rastreoActivoRef.current){
      await detenerRastreoGPS().catch(() => {});
      return;
    }
    rastreoActivoRef.current = false;
    await detenerRastreoGPS().catch(() => {});
    reiniciarGps();
  }




  // =======================================================
  // SINCRONIZACION CON EL BACKEND (fuente de verdad)
  // =======================================================

  async function aplicarEstado(
    j: Jornada | null,
    r: Recorrido | null
  ){

    setJornada(j);
    setRecorrido(r);

    const abierto =
      r && ["esperando_salida", "en_ruta", "en_destino"].includes(r.estado);

    if(abierto && unidadRef.current){
      await asegurarRastreo(unidadRef.current.unidadId).catch((e: any) => {
        // Hallazgo I5: UNA alerta por recorrido, no una por cada
        // resync (con permiso denegado se apilaban sin fin).
        if(avisoUbicacionRef.current !== r!.recorridoId){
          avisoUbicacionRef.current = r!.recorridoId;
          Alert.alert("Ubicación", e.message);
        }
      });
    }

    if(!abierto){
      avisoUbicacionRef.current = null;
      await detenerRastreo();
    }

  }

  const unidadRef = useRef<any>(null);
  const avisoUbicacionRef = useRef<number | null>(null);


  async function resincronizar(){

    if(resincronizandoRef.current){ return; }

    resincronizandoRef.current = true;

    try{

      const datos = await obtenerJornadaActiva();

      await aplicarEstado(
        datos.jornada ?? null,
        datos.recorrido ?? null
      );

    }catch{

      // Sin conexion: se conserva el ultimo estado conocido y
      // NO se inventa nada; el banner de conexion ya avisa.

    }finally{

      resincronizandoRef.current = false;

    }

  }




  // =======================================================
  // CARGA INICIAL
  //
  // Hallazgo C5: TODAS las peticiones criticas se resuelven
  // ANTES de asignar estados. Si algo falla, `unidad` sigue
  // null y la pantalla de error (con Reintentar funcional)
  // se muestra — antes quedaba una app "viva pero muerta"
  // sin socket ni extremos y sin mensaje.
  // =======================================================

  const [intentoCarga, setIntentoCarga] = useState(0);

  useEffect(() => {

    let cancelado = false;

    (async () => {

      try{

        setEstadoCarga("Consultando información...");

        const perfil = await obtenerPerfil();

        if(perfil?.rol_usuario !== "chofer" && perfil?.rol_usuario !== "admin"){
          setEstadoCarga("Esta cuenta no tiene permisos de chofer.");
          Alert.alert(
            "Acceso denegado",
            "Esta cuenta no tiene permisos de chofer. Inicia sesión con una cuenta de chofer.",
            [{ text: "Entendido", onPress: () => { cerrarSesion().catch(() => {}); } }]
          );
          return;
        }

        // 1) Resolver TODO lo critico primero (sin tocar estado)
        const datosUnidad = await obtenerUnidadAsignada();
        const paradas = await obtenerParadasDeRuta(datosUnidad.rutaId);
        const datos = await obtenerJornadaActiva();

        if(cancelado){ return; }

        // 2) Ahora si: publicar estados
        setNombreChofer(
          perfil?.nombre || obtenerUsuarioActual()?.email || "chofer"
        );

        unidadRef.current = datosUnidad;
        setUnidad(datosUnidad);

        if(paradas.length >= 2){
          setExtremos({
            primera: paradas[0],
            ultima: paradas[paradas.length - 1],
          });
        }

        await aplicarEstado(
          datos.jornada ?? null,
          datos.recorrido ?? null
        );

        // 3) Tiempo real
        await conectarSocket(
          (nombre: string, datosEvento: any) => {

            if(nombre === "viaje:iniciado"){
              mostrarAviso({ titulo: "TU VIAJE COMENZÓ", detalle: "¡Buen camino!", icono: "play-circle", color: C.ok });
            }

            if(nombre === "viaje:en_destino"){
              mostrarAviso({
                titulo: "LLEGASTE A",
                detalle: datosEvento?.destino?.nombre ?? "tu destino",
                icono: "checkmark-circle",
                color: C.ok,
              });
            }

            // El backend manda el estado nuevo: reflejarlo.
            resincronizar();

          },
          (conectado: boolean) => {
            // Hallazgo C4: en cada reconexion se recupera el
            // estado por REST (los eventos perdidos durante la
            // caida NUNCA se asumen recibidos).
            setSocketOk(conectado);
            if(conectado){ resincronizar(); }
          }
        ).catch(() => {});

        setEstadoCarga("Listo");

      }catch(error: any){
        if(!cancelado){
          setEstadoCarga("❌ " + error.message);
        }
      }

    })();

    return () => {
      cancelado = true;
      desconectarSocket();
      // Hallazgo I11: si la pantalla se desmonta (p.ej. token
      // caido -> redireccion a /login), el watch GPS no debe
      // quedar vivo enviando en bucle.
      detenerRastreo();
    };

  }, [intentoCarga]);




  // =======================================================
  // CONECTIVIDAD (NetInfo) + APPSTATE
  // =======================================================

  useEffect(() => {

    const sub = NetInfo.addEventListener((estado) => {

      const conectado = Boolean(estado.isConnected);

      setHayInternet((antes) => {

        if(!antes && conectado){
          // Volvio el internet: recuperar el estado REAL.
          resincronizar();
        }

        return conectado;

      });

    });

    return () => sub();

  }, []);


  useEffect(() => {

    const sub = AppState.addEventListener("change", (s) => {
      if(s === "active"){ resincronizar(); }
    });

    return () => sub.remove();

  }, []);


  // Respaldo si el socket esta caido: sondeo ligero cada 20 s
  useEffect(() => {

    const t = setInterval(() => {
      if(!socketConectado() && jornada){ resincronizar(); }
    }, 20000);

    return () => clearInterval(t);

  }, [jornada]);




  // Cuenta llegando a cero: el backend decide la transicion;
  // aqui se consulta y se REINTENTA cada 5 s mientras siga en
  // esperando_salida (hallazgo I8: antes habia un unico intento
  // y "SALIENDO…" podia quedarse pegado sin pings GPS que
  // rescataran la transicion).
  useEffect(() => {

    if(recorrido?.estado !== "esperando_salida"){ return; }
    if(!recorrido.horaProgramadaSalida){ return; }
    if(restanteSalida !== 0){ return; }

    resincronizar();

    const t = setInterval(resincronizar, 5000);

    return () => clearInterval(t);

  }, [restanteSalida === 0, recorrido?.recorridoId, recorrido?.estado]);


  // =======================================================
  // SIN SEÑAL GPS A MITAD DE VIAJE (hallazgo C6)
  //
  // watchPositionAsync calla en silencio si el usuario apaga
  // la ubicacion del sistema en marcha. Se vigila la ultima
  // señal recibida: >45 s sin fix con viaje abierto = avisar
  // (antes la tarjeta seguia diciendo "Compartiendo" en verde).
  // =======================================================

  const [sinSenalGps, setSinSenalGps] = useState(false);
  const ultimaSenalRef = useRef<number>(Date.now());

  useEffect(() => {
    if(gps.horaUbicacion){ ultimaSenalRef.current = gps.horaUbicacion; }
  }, [gps.horaUbicacion]);

  useEffect(() => {

    if(!recorrido){
      setSinSenalGps(false);
      return;
    }

    // Punto de partida: al abrir/cambiar el viaje se da un
    // periodo de gracia completo.
    ultimaSenalRef.current = Date.now();

    const t = setInterval(() => {
      setSinSenalGps(Date.now() - ultimaSenalRef.current > 45000);
    }, 15000);

    return () => clearInterval(t);

  }, [recorrido?.recorridoId]);


  // Pantalla encendida durante el viaje
  useEffect(() => {
    const activo = recorrido?.estado === "en_ruta";
    if(!activo){ return; }
    activateKeepAwakeAsync("recorrido").catch(() => {});
    return () => { deactivateKeepAwake("recorrido"); };
  }, [recorrido?.estado]);


  // Llegada a parada (desde el seguimiento GPS propio)
  useEffect(() => {
    if(!gps.llegada){ return; }
    mostrarAviso({ titulo: "LLEGASTE A", detalle: gps.llegada.nombre, icono: "checkmark-circle", color: C.ok });
  }, [gps.llegada?.en]);




  // =======================================================
  // AVISO EMERGENTE
  // =======================================================

  function mostrarAviso(a: { titulo: string; detalle: string; icono: any; color: string }){
    setAviso(a);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    animAviso.setValue(0);
    Animated.spring(animAviso, { toValue: 1, useNativeDriver: true, bounciness: 8, speed: 12 }).start();
    if(avisoTimer.current){ clearTimeout(avisoTimer.current); }
    avisoTimer.current = setTimeout(() => {
      Animated.timing(animAviso, { toValue: 0, duration: 300, useNativeDriver: true })
        .start(() => setAviso(null));
    }, 3800);
  }

  useEffect(() => () => {
    if(avisoTimer.current){ clearTimeout(avisoTimer.current); }
  }, []);




  // =======================================================
  // ACCIONES (todas confirman contra el backend PRIMERO)
  // =======================================================

  async function accionIniciarJornada(){
    try{
      setCargando(true);
      const r = await iniciarJornada();
      setJornada(r.jornada);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }catch(error: any){
      Alert.alert("No se pudo iniciar la jornada", error.message);
      resincronizar();
    }finally{
      setCargando(false);
    }
  }


  async function accionProgramarSalida(minutos: number){
    if(!modalMinutos){ return; }
    try{
      setProcesandoSalida(true);

      const r =
        modalMinutos.modo === "cambiar"
          ? await cambiarSalida(minutos)
          : await programarSalida(minutos, modalMinutos.origenId);

      await aplicarEstado(jornada, {
        recorridoId: r.recorridoId,
        estado: r.estado,
        direccion: r.direccion,
        origen: r.origen,
        destino: r.destino,
        horaProgramadaSalida: r.horaProgramadaSalida,
        horaInicioReal: r.horaInicioReal ?? null,
      });

      setModalMinutos(null);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }catch(error: any){
      Alert.alert("No se pudo programar", error.message);
      resincronizar();
    }finally{
      setProcesandoSalida(false);
    }
  }


  function accionCancelarSalida(){
    Alert.alert(
      "Cancelar salida",
      "Los estudiantes verán que la salida fue cancelada. ¿Continuar?",
      [
        { text: "No", style: "cancel" },
        {
          text: "Cancelar salida",
          style: "destructive",
          onPress: async () => {
            try{
              setCargando(true);
              // PRIMERO el backend; la UI solo cambia si se confirmo.
              await cancelarSalidaProgramada();
              await aplicarEstado(jornada, null);
            }catch(error: any){
              Alert.alert("No se pudo cancelar", error.message);
              resincronizar();
            }finally{
              setCargando(false);
            }
          },
        },
      ]
    );
  }


  async function accionSalirAhora(){
    try{
      setCargando(true);
      const r = await salirAhora();
      await aplicarEstado(jornada, {
        recorridoId: r.recorridoId,
        estado: r.estado,
        direccion: r.direccion,
        origen: r.origen,
        destino: r.destino,
        horaProgramadaSalida: r.horaProgramadaSalida,
        horaInicioReal: r.horaInicioReal,
      });
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }catch(error: any){
      Alert.alert("No se pudo iniciar el viaje", error.message);
      resincronizar();
    }finally{
      setCargando(false);
    }
  }


  function accionFinalizarViaje(){
    Alert.alert(
      "Finalizar viaje",
      "¿Seguro que quieres terminar este viaje?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Finalizar",
          style: "destructive",
          onPress: async () => {
            try{
              setCargando(true);
              // PRIMERO confirmar en el backend; despues apagar GPS.
              await finalizarRecorridoActual();
              await aplicarEstado(jornada, null);
              setIncidente(null);
            }catch(error: any){
              Alert.alert("No se pudo finalizar", error.message);
              resincronizar();
            }finally{
              setCargando(false);
            }
          },
        },
      ]
    );
  }


  function accionFinalizarJornada(){

    const detalle =
      recorrido?.estado === "esperando_salida"
        ? "La salida programada se cancelará y el autobús dejará de aparecer disponible para los estudiantes."
        : "El autobús dejará de aparecer disponible para los estudiantes.";

    Alert.alert("¿Finalizar jornada?", detalle, [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Finalizar jornada",
        style: "destructive",
        onPress: async () => {
          if(!jornada){ return; }
          try{
            setCargando(true);
            await finalizarJornada(jornada.jornadaId);
            await aplicarEstado(null, null);
            setIncidente(null);
            mostrarAviso({ titulo: "JORNADA FINALIZADA", detalle: "¡Buen trabajo!", icono: "checkmark-done", color: C.brand });
          }catch(error: any){
            Alert.alert("No se pudo finalizar la jornada", error.message);
            resincronizar();
          }finally{
            setCargando(false);
          }
        },
      },
    ]);

  }


  async function confirmarIncidente(){
    if(!tipoSel){ return; }
    try{
      setProcesandoIncidente(true);
      const nota = notaIncidente.trim();
      await reportarIncidente(tipoSel, nota);
      setIncidente({ tipo: tipoSel, mensaje: nota || null });
      setModalIncidente(false);
      setTipoSel(null);
      setNotaIncidente("");
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }catch(error: any){
      Alert.alert("No se pudo reportar", error.message);
    }finally{
      setProcesandoIncidente(false);
    }
  }


  async function resolverIncidente(){
    try{
      // PRIMERO el backend; la UI cambia solo si se confirmo.
      await limpiarIncidente();
      setIncidente(null);
    }catch(error: any){
      Alert.alert("No se pudo resolver", error.message);
    }
  }


  async function salir(){
    if(jornada){
      Alert.alert("Jornada activa", "Finaliza tu jornada antes de cerrar sesión.");
      return;
    }
    Alert.alert("Cerrar sesión", "¿Quieres cerrar tu sesión?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Cerrar sesión", style: "destructive",
        onPress: async () => {
          try{
            await detenerRastreo();
            await desconectarSocket();
            await cerrarSesion();
          }catch(e: any){ Alert.alert("Error", e.message); }
        },
      },
    ]);
  }




  // =======================================================
  // CARGA / ERROR
  // =======================================================

  if(!unidad){

    const hayError = estadoCarga.startsWith("❌") || estadoCarga.includes("permisos");

    return (
      <View style={styles.centrado}>
        <StatusBar style="dark" />
        {hayError ? (
          <>
            <Ionicons name="alert-circle-outline" size={48} color={C.danger} />
            <Text style={styles.textoCarga}>{estadoCarga.replace("❌ ", "")}</Text>
            <Pressable
              onPress={() => setIntentoCarga((n) => n + 1)}
              style={styles.btnReintentar}
            >
              <Text style={styles.btnReintentarTexto}>Reintentar</Text>
            </Pressable>
          </>
        ) : (
          <>
            <ActivityIndicator size="large" color={C.brand} />
            <Text style={styles.textoCarga}>{estadoCarga}</Text>
          </>
        )}
      </View>
    );

  }



  const primerNombre = (nombreChofer || "").trim().split(" ")[0] || "chofer";
  const calidad = calidadPrecision(gps.precision);

  const esperando = recorrido?.estado === "esperando_salida";
  const enRuta = recorrido?.estado === "en_ruta";
  const enDestino = recorrido?.estado === "en_destino";

  // restanteSalida y transcurridoViaje vienen de los hooks
  // useCountdown/useTranscurrido declarados arriba (estado).

  const etiquetaDireccion =
    recorrido?.direccion === "regreso" ? "REGRESO" : "IDA";



  // Boton principal (barra inferior) segun estado
  let accionPrincipal: { texto: string; icono: any; color: string; onPress: () => void } | null = null;

  if(!jornada){
    accionPrincipal = { texto: "INICIAR JORNADA", icono: "sunny", color: C.brand, onPress: accionIniciarJornada };
  }else if(esperando){
    accionPrincipal = { texto: "CANCELAR SALIDA", icono: "close-circle", color: C.danger, onPress: accionCancelarSalida };
  }else if(enRuta){
    accionPrincipal = { texto: "FINALIZAR VIAJE", icono: "stop-circle", color: C.danger, onPress: accionFinalizarViaje };
  }else if(enDestino){
    accionPrincipal = {
      texto: "PROGRAMAR REGRESO", icono: "swap-horizontal", color: C.brand,
      onPress: () => setModalMinutos({ modo: "programar", origenId: null }),
    };
  }else{
    accionPrincipal = { texto: "FINALIZAR JORNADA", icono: "moon", color: C.danger, onPress: accionFinalizarJornada };
  }




  // =======================================================
  // PANTALLA
  // =======================================================

  return (

    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>

      <StatusBar style="dark" />


      {/* AVISO EMERGENTE */}
      {aviso && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.aviso,
            {
              backgroundColor: aviso.color,
              opacity: animAviso,
              transform: [{ translateY: animAviso.interpolate({ inputRange: [0, 1], outputRange: [-90, 0] }) }],
            },
          ]}
        >
          <Ionicons name={aviso.icono} size={30} color="#fff" />
          <View style={styles.avisoTextos}>
            <Text style={styles.avisoLabel}>{aviso.titulo}</Text>
            <Text style={styles.avisoNombre} numberOfLines={1}>{aviso.detalle}</Text>
          </View>
        </Animated.View>
      )}


      {/* BANNER SIN CONEXION */}
      {!hayInternet && (
        <View style={styles.bannerOffline}>
          <Ionicons name="cloud-offline" size={16} color="#fff" />
          <Text style={styles.bannerOfflineTexto}>
            Sin conexión. Reintentando…
            {pendientesGps > 0 ? ` (${pendientesGps} ubicaciones guardadas)` : ""}
          </Text>
        </View>
      )}


      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>


        {/* ENCABEZADO */}
        <View style={styles.header}>
          <View style={styles.headerIzq}>
            <View style={styles.logoCuadro}>
              <Ionicons name="bus" size={20} color="#fff" />
            </View>
            <View>
              <Text style={styles.marca}>Ruta Durango</Text>
              <Text style={styles.subtitulo}>Panel del chofer</Text>
            </View>
          </View>
          <Pressable onPress={salir} disabled={cargando} style={styles.btnSalir} hitSlop={8}>
            <Ionicons name="log-out-outline" size={22} color={C.inkSoft} />
          </Pressable>
        </View>



        {/* ===================== HERO POR ESTADO ===================== */}

        {!jornada && (
          <View style={[styles.hero, styles.heroInactivo]}>
            <Text style={styles.heroSaludo}>¡Hola, {primerNombre}! 👋</Text>
            <Text style={styles.heroListo}>Inicia tu jornada para comenzar a trabajar</Text>
            <View style={styles.heroFilaOff}>
              <View style={styles.puntoOff} />
              <Text style={styles.heroEstadoOff}>Fuera de servicio</Text>
            </View>
          </View>
        )}


        {jornada && !recorrido && (
          <View style={[styles.hero, styles.heroInactivo]}>
            <View style={styles.heroFila}>
              <PuntoVivo color={C.brand} />
              <Text style={[styles.heroEstado, { color: C.brand }]}>JORNADA ACTIVA</Text>
            </View>
            <Text style={[styles.heroSaludo, { marginTop: 10 }]}>¿Desde dónde sales?</Text>
            <Text style={styles.heroListo}>Elige tu punto de salida y programa la hora</Text>
          </View>
        )}


        {esperando && (
          <View style={[styles.hero, styles.heroEspera]}>
            <View style={styles.heroFila}>
              <PuntoVivo color={C.brand} />
              <Text style={[styles.heroEstado, { color: C.brand }]}>SALIDA PROGRAMADA</Text>
            </View>
            <Text style={styles.heroTimer}>
              {restanteSalida > 0 ? formatearMs(restanteSalida) : "SALIENDO…"}
            </Text>
            <Text style={styles.heroSub}>
              {recorrido?.origen?.nombre ?? "Origen"} → {recorrido?.destino?.nombre ?? "Destino"}
            </Text>
            <View style={styles.chipDireccion}>
              <Ionicons name={recorrido?.direccion === "regreso" ? "arrow-back" : "arrow-forward"} size={13} color={C.brandDark} />
              <Text style={styles.chipDireccionTexto}>{etiquetaDireccion}</Text>
            </View>
          </View>
        )}


        {enRuta && (
          <View style={[styles.hero, styles.heroActivo]}>
            <View style={styles.heroFila}>
              <PuntoVivo color={C.ok} />
              <Text style={styles.heroEstado}>EN RUTA · {etiquetaDireccion}</Text>
            </View>
            <Text style={styles.heroTimer}>{formatearMs(transcurridoViaje)}</Text>
            <Text style={styles.heroSub}>
              Destino: {recorrido?.destino?.nombre ?? "—"}
            </Text>
          </View>
        )}


        {enDestino && (
          <View style={[styles.hero, styles.heroActivo]}>
            <View style={styles.heroFila}>
              <Ionicons name="checkmark-circle" size={22} color={C.ok} />
              <Text style={styles.heroEstado}>LLEGASTE A TU DESTINO</Text>
            </View>
            <Text style={[styles.heroSaludo, { marginTop: 8 }]} numberOfLines={1}>
              {recorrido?.destino?.nombre ?? "Destino"}
            </Text>
            <Text style={styles.heroListo}>
              Programa tu regreso cuando estés listo
            </Text>
          </View>
        )}



        {/* ===================== SELECCION DE ORIGEN ===================== */}

        {jornada && !recorrido && extremos && (
          <View style={styles.origenGrupo}>
            {[extremos.primera, extremos.ultima].map((parada) => (
              <Pressable
                key={parada.id}
                onPress={() => setModalMinutos({ modo: "programar", origenId: parada.id })}
                disabled={cargando}
                style={({ pressed }) => [styles.origenCard, { opacity: pressed ? 0.85 : 1 }]}
              >
                <View style={styles.origenIcono}>
                  <Ionicons
                    name={parada.id === extremos.primera.id ? "storefront" : "school"}
                    size={26}
                    color={C.brand}
                  />
                </View>
                <Text style={styles.origenNombre} numberOfLines={2}>{parada.nombre}</Text>
                <View style={styles.origenCtaFila}>
                  <Text style={styles.origenCta}>Salir de aquí</Text>
                  <Ionicons name="chevron-forward" size={15} color={C.brand} />
                </View>
              </Pressable>
            ))}
          </View>
        )}



        {/* UNIDAD / RUTA */}
        <View style={styles.card}>
          <InfoRow icono="bus-outline" etiqueta="Tu unidad" valor={unidad.nombreUnidad} />
          <View style={styles.sep} />
          <InfoRow icono="trail-sign-outline" etiqueta="Tu ruta" valor={unidad.ruta} color={unidad.colorRuta} />
        </View>



        {/* ESPERANDO: cambiar / salir ahora */}
        {esperando && (
          <View style={styles.filaBotones}>
            <Pressable
              onPress={() => setModalMinutos({ modo: "cambiar", origenId: null })}
              disabled={cargando}
              style={({ pressed }) => [styles.btnMitad, { opacity: pressed ? 0.85 : 1 }]}
            >
              <Ionicons name="time-outline" size={19} color={C.brand} />
              <Text style={styles.btnMitadTexto}>Cambiar tiempo</Text>
            </Pressable>
            <Pressable
              onPress={accionSalirAhora}
              disabled={cargando}
              style={({ pressed }) => [styles.btnMitad, styles.btnMitadLleno, { opacity: pressed ? 0.85 : 1 }]}
            >
              <Ionicons name="play" size={19} color="#fff" />
              <Text style={[styles.btnMitadTexto, { color: "#fff" }]}>Salir ahora</Text>
            </Pressable>
          </View>
        )}



        {/* PRÓXIMA PARADA (en ruta) */}
        {enRuta && gps.siguienteParadaNombre && (
          <View style={styles.proxima}>
            <View style={styles.proximaHeader}>
              <Ionicons name="flag" size={16} color="rgba(255,255,255,0.9)" />
              <Text style={styles.proximaLabel}>PRÓXIMA PARADA</Text>
            </View>
            <View style={styles.proximaFila}>
              <Text style={styles.proximaNombre} numberOfLines={1}>{gps.siguienteParadaNombre}</Text>
              <Text style={styles.proximaDist}>{formatearDistancia(gps.distanciaSiguiente)}</Text>
            </View>
          </View>
        )}



        {/* ESTADO GPS + CONEXIÓN (con viaje abierto) */}
        {recorrido && (
          <View style={styles.card}>
            {sinSenalGps ? (
              <View style={styles.gpsFila}>
                <View style={[styles.gpsIcono, { backgroundColor: C.dangerWash }]}>
                  <Ionicons name="warning" size={18} color={C.danger} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.gpsTitulo, { color: C.danger }]}>
                    Sin señal de GPS
                  </Text>
                  <Text style={styles.gpsSub}>
                    Revisa que la ubicación del teléfono esté activada
                  </Text>
                </View>
              </View>
            ) : gps.error || pendientesGps > 0 ? (
              <View style={styles.gpsFila}>
                <View style={[styles.gpsIcono, { backgroundColor: C.amberWash }]}>
                  <Ionicons name="cloud-offline" size={18} color={C.amber} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.gpsTitulo, { color: C.amber }]}>
                    {pendientesGps > 0
                      ? `${pendientesGps} ubicaciones en espera`
                      : "No se pudo enviar tu ubicación"}
                  </Text>
                  <Text style={styles.gpsSub}>Se enviarán al recuperar conexión</Text>
                </View>
              </View>
            ) : (
              <View style={styles.gpsFila}>
                <View style={[styles.gpsIcono, { backgroundColor: C.okWash }]}>
                  <Ionicons name="wifi" size={18} color={calidad.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.gpsTitulo}>Compartiendo tu ubicación</Text>
                  <Text style={styles.gpsSub}>
                    Señal {calidad.texto} · {gps.enviados} enviadas
                    {socketOk ? " · tiempo real" : ""}
                  </Text>
                </View>
                <Ionicons name="checkmark-circle" size={24} color={C.ok} />
              </View>
            )}
          </View>
        )}



        {/* INCIDENTE (con viaje abierto) */}
        {recorrido && (
          incidente ? (
            <View style={styles.incidenteCard}>
              <View style={styles.incidenteIcono}>
                <Ionicons name="warning" size={22} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.incidenteLabel}>INCIDENTE REPORTADO</Text>
                <Text style={styles.incidenteTipo}>{labelIncidente(incidente.tipo)}</Text>
                {incidente.mensaje ? (
                  <Text style={styles.incidenteMsg} numberOfLines={2}>{incidente.mensaje}</Text>
                ) : null}
              </View>
              <Pressable onPress={resolverIncidente} style={styles.incidenteResolver} hitSlop={6}>
                <Text style={styles.incidenteResolverTexto}>Resolver</Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={() => setModalIncidente(true)}
              style={({ pressed }) => [styles.btnIncidente, { opacity: pressed ? 0.85 : 1 }]}
            >
              <Ionicons name="warning-outline" size={20} color={C.danger} />
              <Text style={styles.btnIncidenteTexto}>Reportar incidente</Text>
            </Pressable>
          )
        )}



        {/* EN DESTINO: finalizar viaje sin programar regreso */}
        {enDestino && (
          <Pressable
            onPress={accionFinalizarViaje}
            style={({ pressed }) => [styles.btnIncidente, { opacity: pressed ? 0.85 : 1 }]}
          >
            <Ionicons name="stop-circle-outline" size={20} color={C.danger} />
            <Text style={styles.btnIncidenteTexto}>Finalizar viaje (sin regreso)</Text>
          </Pressable>
        )}



        {/* NAVEGACIÓN SECUNDARIA */}
        <Pressable
          onPress={() => router.push({
            pathname: "/mapa",
            params: { rutaId: String(unidad.rutaId), colorRuta: unidad.colorRuta ?? "" },
          })}
          style={({ pressed }) => [styles.btnMapa, { opacity: pressed ? 0.85 : 1 }]}
        >
          <View style={styles.btnMapaIzq}>
            <View style={styles.btnMapaIcono}>
              <Ionicons name="map" size={20} color={C.brand} />
            </View>
            <Text style={styles.btnMapaTexto}>Ver mapa de la ruta</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={C.inkFaint} />
        </Pressable>


        {(enRuta || enDestino) && (
          <Pressable
            onPress={() => router.push({
              pathname: "/progreso",
              params: {
                rutaId: String(unidad.rutaId),
                colorRuta: unidad.colorRuta ?? "",
                direccion: recorrido?.direccion ?? "ida",
                origenId: String(recorrido?.origen?.id ?? ""),
              },
            })}
            style={({ pressed }) => [styles.btnMapa, { opacity: pressed ? 0.85 : 1 }]}
          >
            <View style={styles.btnMapaIzq}>
              <View style={styles.btnMapaIcono}>
                <Ionicons name="list" size={20} color={C.brand} />
              </View>
              <Text style={styles.btnMapaTexto}>Progreso del viaje</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.inkFaint} />
          </Pressable>
        )}


        {!recorrido && (
          <Pressable
            onPress={() => router.push("/historial")}
            style={({ pressed }) => [styles.btnMapa, { opacity: pressed ? 0.85 : 1 }]}
          >
            <View style={styles.btnMapaIzq}>
              <View style={styles.btnMapaIcono}>
                <Ionicons name="time-outline" size={20} color={C.brand} />
              </View>
              <Text style={styles.btnMapaTexto}>Mis recorridos</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.inkFaint} />
          </Pressable>
        )}


        {/* FINALIZAR JORNADA (accesible tambien en destino) */}
        {jornada && enDestino && (
          <Pressable
            onPress={accionFinalizarJornada}
            style={({ pressed }) => [styles.btnMapa, { opacity: pressed ? 0.85 : 1 }]}
          >
            <View style={styles.btnMapaIzq}>
              <View style={[styles.btnMapaIcono, { backgroundColor: C.dangerWash }]}>
                <Ionicons name="moon" size={20} color={C.danger} />
              </View>
              <Text style={styles.btnMapaTexto}>Finalizar jornada</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.inkFaint} />
          </Pressable>
        )}



        {/* AVISO EXPO GO */}
        {ES_EXPO_GO && recorrido && (
          <View style={styles.expoGo}>
            <Ionicons name="information-circle-outline" size={18} color={C.amber} />
            <Text style={styles.expoGoTexto}>
              Mantén la app abierta durante el viaje para compartir tu ubicación.
            </Text>
          </View>
        )}


        <View style={{ height: 4 }} />

      </ScrollView>



      {/* BOTÓN PRINCIPAL */}
      {accionPrincipal && (
        <View style={styles.barraAccion}>
          <Pressable
            onPress={accionPrincipal.onPress}
            disabled={cargando}
            style={({ pressed }) => [
              styles.btnPrincipal,
              { backgroundColor: accionPrincipal!.color, opacity: pressed || cargando ? 0.9 : 1 },
            ]}
          >
            {cargando ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons name={accionPrincipal.icono} size={24} color="#fff" />
                <Text style={styles.btnPrincipalTexto}>{accionPrincipal.texto}</Text>
              </>
            )}
          </Pressable>
        </View>
      )}



      {/* MODAL: MINUTOS DE SALIDA */}
      <Modal
        visible={modalMinutos !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setModalMinutos(null)}
      >
        <Pressable style={styles.modalFondo} onPress={() => setModalMinutos(null)}>
          <Pressable style={styles.modalCaja} onPress={() => {}}>
            <View style={styles.modalIcono}>
              <Ionicons name="timer-outline" size={26} color={C.brand} />
            </View>
            <Text style={styles.modalTitulo}>
              {modalMinutos?.modo === "cambiar" ? "¿Nuevo tiempo de salida?" : "¿En cuánto sales?"}
            </Text>
            <Text style={styles.modalSub}>
              Los estudiantes verán la misma cuenta regresiva que tú.
            </Text>
            <View style={styles.modalGrid}>
              {OPCIONES_MINUTOS.map((m) => (
                <Pressable
                  key={m}
                  onPress={() => accionProgramarSalida(m)}
                  disabled={procesandoSalida}
                  style={({ pressed }) => [styles.opcionMin, { opacity: pressed || procesandoSalida ? 0.6 : 1 }]}
                >
                  <Text style={styles.opcionMinNum}>{m}</Text>
                  <Text style={styles.opcionMinLabel}>min</Text>
                </Pressable>
              ))}
            </View>
            {procesandoSalida && <ActivityIndicator color={C.brand} style={{ marginTop: 14 }} />}
            <Pressable onPress={() => setModalMinutos(null)} disabled={procesandoSalida} style={styles.modalCancelar}>
              <Text style={styles.modalCancelarTexto}>Cancelar</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>



      {/* MODAL: REPORTAR INCIDENTE */}
      <Modal visible={modalIncidente} transparent animationType="fade" onRequestClose={() => setModalIncidente(false)}>
        <Pressable style={styles.modalFondo} onPress={() => setModalIncidente(false)}>
          <Pressable style={styles.modalCaja} onPress={() => {}}>
            <View style={[styles.modalIcono, { backgroundColor: C.dangerWash }]}>
              <Ionicons name="warning" size={26} color={C.danger} />
            </View>
            <Text style={styles.modalTitulo}>Reportar incidente</Text>
            <Text style={styles.modalSub}>Se avisará a los estudiantes de un posible retraso.</Text>

            <View style={styles.tiposLista}>
              {TIPOS_INCIDENTE.map((t) => {
                const activo = tipoSel === t.clave;
                return (
                  <Pressable
                    key={t.clave}
                    onPress={() => setTipoSel(t.clave)}
                    style={[styles.tipoItem, activo && styles.tipoItemActivo]}
                  >
                    <Ionicons name={t.icono} size={20} color={activo ? C.danger : C.inkSoft} />
                    <Text style={[styles.tipoTexto, activo && { color: C.danger, fontWeight: "800" }]}>{t.label}</Text>
                    {activo && <Ionicons name="checkmark-circle" size={20} color={C.danger} />}
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              placeholder="Nota para los estudiantes (opcional)"
              placeholderTextColor={C.inkFaint}
              value={notaIncidente}
              onChangeText={setNotaIncidente}
              style={styles.notaInput}
              maxLength={200}
            />

            <Pressable
              onPress={confirmarIncidente}
              disabled={!tipoSel || procesandoIncidente}
              style={({ pressed }) => [
                styles.modalBotonDanger,
                { opacity: (!tipoSel || procesandoIncidente || pressed) ? 0.6 : 1 },
              ]}
            >
              {procesandoIncidente ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalBotonTexto}>Reportar</Text>}
            </Pressable>

            <Pressable onPress={() => setModalIncidente(false)} disabled={procesandoIncidente} style={styles.modalCancelar}>
              <Text style={styles.modalCancelarTexto}>Cancelar</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>


    </SafeAreaView>

  );

}




// =========================================================
// COMPONENTES AUXILIARES
// =========================================================

function InfoRow({ icono, etiqueta, valor, color }: {
  icono: any; etiqueta: string; valor: string; color?: string;
}){
  return (
    <View style={styles.infoRow}>
      <View style={styles.infoIzq}>
        <View style={styles.infoIcono}>
          <Ionicons name={icono} size={18} color={C.brand} />
        </View>
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.infoEtiqueta}>{etiqueta}</Text>
          <Text style={styles.infoValor} numberOfLines={1}>{valor}</Text>
        </View>
      </View>
      {color ? <View style={[styles.puntoRuta, { backgroundColor: color }]} /> : null}
    </View>
  );
}




// =========================================================
// ESTILOS
// =========================================================

const styles = StyleSheet.create({

  safe: { flex: 1, backgroundColor: C.bg },
  scroll: { padding: 20, paddingBottom: 16, gap: 14 },

  centrado: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: C.bg, gap: 14, padding: 30 },
  textoCarga: { color: C.inkSoft, fontSize: 15, textAlign: "center" },
  btnReintentar: { marginTop: 6, backgroundColor: C.brand, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 28 },
  btnReintentarTexto: { color: "#fff", fontWeight: "800", fontSize: 15 },


  // Aviso overlay
  aviso: {
    position: "absolute", top: 8, left: 16, right: 16, zIndex: 100,
    flexDirection: "row", alignItems: "center", gap: 12,
    paddingVertical: 14, paddingHorizontal: 18, borderRadius: 16,
    shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
  avisoTextos: { flex: 1 },
  avisoLabel: { color: "rgba(255,255,255,0.85)", fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  avisoNombre: { color: "#fff", fontSize: 18, fontWeight: "800", marginTop: 1 },


  // Banner offline
  bannerOffline: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: C.danger, paddingVertical: 8, paddingHorizontal: 14,
  },
  bannerOfflineTexto: { color: "#fff", fontSize: 13, fontWeight: "700" },


  // Header
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  headerIzq: { flexDirection: "row", alignItems: "center", gap: 12 },
  logoCuadro: { width: 44, height: 44, borderRadius: 13, backgroundColor: C.brand, alignItems: "center", justifyContent: "center" },
  marca: { fontSize: 20, fontWeight: "800", color: C.ink, letterSpacing: -0.3 },
  subtitulo: { fontSize: 13, color: C.inkSoft, marginTop: 1 },
  btnSalir: {
    width: 42, height: 42, borderRadius: 12, backgroundColor: "#fff",
    borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center",
  },


  // Hero
  hero: { borderRadius: 20, padding: 22, borderWidth: 1 },
  heroActivo: { backgroundColor: C.okWash, borderColor: "#c7ead4" },
  heroEspera: { backgroundColor: C.brandWash, borderColor: "#c9dff7" },
  heroInactivo: { backgroundColor: "#fff", borderColor: C.line },

  heroFila: { flexDirection: "row", alignItems: "center", gap: 12 },
  heroEstado: { fontSize: 14, fontWeight: "800", letterSpacing: 1.2, color: C.ok },
  heroTimer: { fontSize: 56, fontWeight: "800", color: C.ink, fontVariant: ["tabular-nums"], marginTop: 8, letterSpacing: -1 },
  heroSub: { fontSize: 15, color: C.inkSoft, marginTop: 2, fontWeight: "600" },

  heroSaludo: { fontSize: 26, fontWeight: "800", color: C.ink, letterSpacing: -0.4 },
  heroListo: { fontSize: 15, color: C.inkSoft, marginTop: 4 },
  heroFilaOff: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 16 },
  puntoOff: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.inkFaint },
  heroEstadoOff: { fontSize: 13, fontWeight: "700", color: C.inkSoft, letterSpacing: 0.5 },

  chipDireccion: {
    flexDirection: "row", alignItems: "center", gap: 5, alignSelf: "flex-start",
    backgroundColor: "#fff", borderRadius: 20, paddingVertical: 5, paddingHorizontal: 11, marginTop: 12,
  },
  chipDireccionTexto: { fontSize: 12, fontWeight: "800", color: C.brandDark, letterSpacing: 0.6 },

  vivoWrap: { width: 14, height: 14, alignItems: "center", justifyContent: "center" },
  vivoAnillo: { position: "absolute", width: 12, height: 12, borderRadius: 6 },
  vivoNucleo: { width: 12, height: 12, borderRadius: 6 },


  // Seleccion de origen
  origenGrupo: { flexDirection: "row", gap: 12 },
  origenCard: {
    flex: 1, backgroundColor: "#fff", borderRadius: 18, padding: 16,
    borderWidth: 1.5, borderColor: C.line, gap: 10,
  },
  origenIcono: {
    width: 46, height: 46, borderRadius: 13, backgroundColor: C.brandWash,
    alignItems: "center", justifyContent: "center",
  },
  origenNombre: { fontSize: 16, fontWeight: "800", color: C.ink, minHeight: 40 },
  origenCtaFila: { flexDirection: "row", alignItems: "center", gap: 3 },
  origenCta: { fontSize: 13, fontWeight: "700", color: C.brand },


  // Card genérica
  card: { backgroundColor: C.card, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: C.line },
  sep: { height: 1, backgroundColor: C.line, marginVertical: 12 },

  infoRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  infoIzq: { flexDirection: "row", alignItems: "center", gap: 12, flexShrink: 1 },
  infoIcono: { width: 38, height: 38, borderRadius: 11, backgroundColor: C.brandWash, alignItems: "center", justifyContent: "center" },
  infoEtiqueta: { fontSize: 12, color: C.inkSoft, fontWeight: "600", textTransform: "uppercase", letterSpacing: 0.4 },
  infoValor: { fontSize: 16, color: C.ink, fontWeight: "700", marginTop: 1 },
  puntoRuta: { width: 14, height: 14, borderRadius: 7, marginLeft: 10 },


  // Fila de botones (cambiar / salir ahora)
  filaBotones: { flexDirection: "row", gap: 12 },
  btnMitad: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
    backgroundColor: "#fff", borderRadius: 16, paddingVertical: 15,
    borderWidth: 1.5, borderColor: C.brand,
  },
  btnMitadLleno: { backgroundColor: C.brand },
  btnMitadTexto: { fontSize: 15, fontWeight: "800", color: C.brand },


  // Próxima parada
  proxima: {
    backgroundColor: C.brand, borderRadius: 18, padding: 18,
    shadowColor: C.brand, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 4,
  },
  proximaHeader: { flexDirection: "row", alignItems: "center", gap: 7, marginBottom: 8 },
  proximaLabel: { color: "rgba(255,255,255,0.9)", fontSize: 12, fontWeight: "700", letterSpacing: 1 },
  proximaFila: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  proximaNombre: { color: "#fff", fontSize: 21, fontWeight: "800", flexShrink: 1 },
  proximaDist: { color: "#fff", fontSize: 21, fontWeight: "800", fontVariant: ["tabular-nums"] },


  // GPS
  gpsFila: { flexDirection: "row", alignItems: "center", gap: 12 },
  gpsIcono: { width: 38, height: 38, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  gpsTitulo: { fontSize: 15, fontWeight: "700", color: C.ink },
  gpsSub: { fontSize: 13, color: C.inkSoft, marginTop: 1 },


  // Incidente
  btnIncidente: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9,
    backgroundColor: "#fff", borderRadius: 16, paddingVertical: 15,
    borderWidth: 1.5, borderColor: C.danger, borderStyle: "dashed",
  },
  btnIncidenteTexto: { fontSize: 15, fontWeight: "700", color: C.danger },

  incidenteCard: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: C.danger, borderRadius: 18, padding: 16,
    shadowColor: C.danger, shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 4,
  },
  incidenteIcono: { width: 42, height: 42, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  incidenteLabel: { color: "rgba(255,255,255,0.85)", fontSize: 11, fontWeight: "700", letterSpacing: 1 },
  incidenteTipo: { color: "#fff", fontSize: 17, fontWeight: "800", marginTop: 1 },
  incidenteMsg: { color: "rgba(255,255,255,0.9)", fontSize: 13, marginTop: 2 },
  incidenteResolver: { backgroundColor: "rgba(255,255,255,0.22)", borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12 },
  incidenteResolverTexto: { color: "#fff", fontWeight: "800", fontSize: 13 },

  tiposLista: { width: "100%", marginTop: 18, gap: 8 },
  tipoItem: {
    flexDirection: "row", alignItems: "center", gap: 12,
    backgroundColor: "#f4f7fb", borderRadius: 12, paddingVertical: 13, paddingHorizontal: 14,
    borderWidth: 1.5, borderColor: "transparent",
  },
  tipoItemActivo: { borderColor: C.danger, backgroundColor: C.dangerWash },
  tipoTexto: { flex: 1, fontSize: 15, fontWeight: "600", color: C.ink },

  notaInput: {
    width: "100%", marginTop: 12, backgroundColor: "#f4f7fb", borderRadius: 12,
    borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: C.ink,
  },

  modalBotonDanger: {
    width: "100%", marginTop: 16, backgroundColor: C.danger, borderRadius: 14, paddingVertical: 15, alignItems: "center",
  },
  modalBotonTexto: { color: "#fff", fontSize: 16, fontWeight: "800" },


  // Botones de navegación
  btnMapa: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: C.card, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14,
    borderWidth: 1, borderColor: C.line,
  },
  btnMapaIzq: { flexDirection: "row", alignItems: "center", gap: 12 },
  btnMapaIcono: { width: 38, height: 38, borderRadius: 11, backgroundColor: C.brandWash, alignItems: "center", justifyContent: "center" },
  btnMapaTexto: { fontSize: 15, fontWeight: "700", color: C.ink },


  // Expo Go
  expoGo: {
    flexDirection: "row", alignItems: "center", gap: 9,
    backgroundColor: C.amberWash, borderRadius: 12, padding: 12,
  },
  expoGoTexto: { color: C.amber, fontSize: 13, lineHeight: 18, flexShrink: 1 },


  // Barra de acción fija
  barraAccion: {
    paddingHorizontal: 20, paddingTop: 10, paddingBottom: 6,
    backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.line,
  },
  btnPrincipal: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10,
    borderRadius: 16, paddingVertical: 18,
    shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 4,
  },
  btnPrincipalTexto: { color: "#fff", fontSize: 17, fontWeight: "800", letterSpacing: 0.5 },


  // Modales
  modalFondo: { flex: 1, backgroundColor: "rgba(10,20,32,0.55)", justifyContent: "center", alignItems: "center", padding: 28 },
  modalCaja: { width: "100%", maxWidth: 360, backgroundColor: "#fff", borderRadius: 24, padding: 24, alignItems: "center" },
  modalIcono: { width: 54, height: 54, borderRadius: 16, backgroundColor: C.brandWash, alignItems: "center", justifyContent: "center", marginBottom: 14 },
  modalTitulo: { fontSize: 20, fontWeight: "800", color: C.ink },
  modalSub: { fontSize: 13, color: C.inkSoft, textAlign: "center", marginTop: 6, lineHeight: 19 },

  modalGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 20, justifyContent: "center" },
  opcionMin: {
    width: "30%", aspectRatio: 1.15, backgroundColor: "#f4f7fb", borderRadius: 16,
    borderWidth: 1, borderColor: C.line, alignItems: "center", justifyContent: "center",
  },
  opcionMinNum: { fontSize: 27, fontWeight: "800", color: C.brand },
  opcionMinLabel: { fontSize: 12, color: C.inkSoft, fontWeight: "600" },

  modalCancelar: { marginTop: 20, paddingVertical: 8 },
  modalCancelarTexto: { fontSize: 15, fontWeight: "700", color: C.inkSoft },

});
