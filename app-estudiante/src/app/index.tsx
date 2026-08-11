// Pantalla principal del estudiante (solo CONSULTA).
//
// Composicion (reconstruccion de la capa de UI, Opcion B):
//
//   useMonitoreoRuta  → motor de datos (REST → socket → fallback)
//   TarjetaEstado     → hero arriba: ¿que esta pasando? + cuenta
//   MapView           → protagonista, pantalla completa
//   ProximaParada     → tarjeta inferior en ruta
//   ListaParadas      → ✓ ● ○ en el orden de la direccion
//   EstadoGps         → 🟢🟡🔴 honestidad de la ubicacion
//   BarraConexion     → en vivo / reconectando / sin conexion
//
// El cronometro vive en <Cronometro> (useCountdown, valor en
// ESTADO): esa es la correccion del bug del contador congelado
// bajo el React Compiler. Solo ese componente se re-renderiza
// cada segundo.

import {
  Fragment,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Pressable,
  Animated,
  Alert,
} from "react-native";

import MapView, { Marker, Polyline } from "react-native-maps";

import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import * as Haptics from "expo-haptics";

import { useMonitoreoRuta } from "../hooks/useMonitoreoRuta";

import {
  estadoVisibleUnidad,
  paradasAlcanzadas,
  coordenadaValida,
} from "../estado/viaje.estado";

import { C } from "../estilos/paleta";

import { TarjetaEstado } from "../componentes/TarjetaEstado";
import { ProximaParada } from "../componentes/ProximaParada";
import { ListaParadas } from "../componentes/ListaParadas";
import { EstadoGps } from "../componentes/EstadoGps";
import { BarraConexion } from "../componentes/BarraConexion";
import { MarcadorBus } from "../componentes/MarcadorBus";

import { useRasterBreve } from "../hooks/useRasterBreve";

import {
  guardarMiParada,
  obtenerMiParada,
  limpiarMiParada,
} from "../servicios/miParada";

import {
  obtenerUsuarioActual,
  cerrarSesion,
} from "../servicios/auth.servicio";

import { obtenerPerfil } from "../servicios/usuarios.servicio";


const REGION_DEFAULT = {
  latitude: 24.012,
  longitude: -104.63,
  latitudeDelta: 0.09,
  longitudeDelta: 0.09,
};

// Umbral (min) para avisar "tu camión está por llegar"
const UMBRAL_AVISO = 4;


type Parada = {
  id: number; nombre: string; orden: number;
  latitud: number; longitud: number;
};

type MiParada = Parada & { rutaId: number; rutaNombre: string; rutaColor: string };


const INCIDENTES: Record<string, string> = {
  averia: "Avería mecánica",
  trafico: "Tráfico pesado",
  bloqueo: "Bloqueo / desvío",
  otro: "Incidente",
};


function distanciaMetros(la1: number, lo1: number, la2: number, lo2: number){
  const R = 6371000;
  const r = (g: number) => (g * Math.PI) / 180;
  const dLa = r(la2 - la1), dLo = r(lo2 - lo1);
  const a = Math.sin(dLa / 2) ** 2 +
    Math.cos(r(la1)) * Math.cos(r(la2)) * Math.sin(dLo / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}


// ETA direccional a una parada (sin circuito): null si el viaje
// actual no pasa por ella. Nada se inventa.
function etaCamionAParada(camion: any, paradas: Parada[], miParadaId: number){
  if(!paradas || paradas.length === 0){ return null; }
  if(!camion.viaje || camion.viaje.estado !== "en_ruta"){ return null; }

  const paso = camion.viaje.direccion === "regreso" ? -1 : 1;

  const iNext = paradas.findIndex((p) => p.id === camion.siguienteId);
  const iMine = paradas.findIndex((p) => p.id === miParadaId);
  if(iNext < 0 || iMine < 0){ return null; }

  if(paso === 1 ? iMine < iNext : iMine > iNext){ return null; }

  let dist = Number(camion.distancia) || 0;
  let i = iNext;

  while(i !== iMine){
    const j = i + paso;
    if(j < 0 || j >= paradas.length){ return null; }
    dist += distanciaMetros(
      paradas[i].latitud, paradas[i].longitud,
      paradas[j].latitud, paradas[j].longitud
    );
    i = j;
  }

  const vel = Number(camion.velocidadEstimada) > 0 ? Number(camion.velocidadEstimada) : 20;
  return { minutos: Math.max(0, Math.round(dist / (vel * 1000 / 60))), distancia: dist };
}



// Marcador de una parada. Vista personalizada → mismo control
// de raster que el bus (en Android, congelar el raster desde el
// primer frame puede capturar la vista vacia y dejar el marker
// invisible; ver useRasterBreve).
function MarcadorParada({
  parada,
  color,
  esMia,
  onPress,
}: {
  parada: Parada;
  color: string;
  esMia: boolean;
  onPress: () => void;
}){

  const rasterizando = useRasterBreve([esMia, color]);

  return (
    <Marker
      coordinate={{ latitude: parada.latitud, longitude: parada.longitud }}
      title={parada.nombre}
      description={esMia ? "Tu parada" : "Tocar para seguir"}
      anchor={{ x: 0.5, y: esMia ? 1 : 0.5 }}
      onPress={onPress}
      tracksViewChanges={rasterizando}
    >
      {esMia ? (
        <Ionicons name="location" size={38} color={C.ok} />
      ) : (
        <View style={[est.paradaDot, { borderColor: color }]} />
      )}
    </Marker>
  );

}


export default function Index(){


  // ── Avisos emergentes ────────────────────────────────────
  const [aviso, setAviso] =
    useState<{ emoji: string; titulo: string; sub: string } | null>(null);
  const animAviso = useRef(new Animated.Value(0)).current;
  const avisoTimer = useRef<any>(null);
  const avisadoRef = useRef(false);

  function mostrarAviso(a: { emoji: string; titulo: string; sub: string }){
    setAviso(a);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    animAviso.setValue(0);
    Animated.spring(animAviso, { toValue: 1, useNativeDriver: true, bounciness: 9, speed: 12 }).start();
    if(avisoTimer.current){ clearTimeout(avisoTimer.current); }
    avisoTimer.current = setTimeout(() => {
      Animated.timing(animAviso, { toValue: 0, duration: 300, useNativeDriver: true })
        .start(() => setAviso(null));
    }, 6000);
  }

  useEffect(() => () => {
    if(avisoTimer.current){ clearTimeout(avisoTimer.current); }
  }, []);


  // ── Motor de datos (REST → socket → fallback) ────────────
  const {
    rutas,
    paradasPorRuta,
    camiones,
    cargando,
    error,
    socketOk,
    restFallo,
    ahoraLento,
  } = useMonitoreoRuta((nombre) => {

    if(nombre === "salida:cancelada"){
      mostrarAviso({
        emoji: "❌",
        titulo: "Salida cancelada",
        sub: "El chofer canceló la salida programada.",
      });
    }

    if(nombre === "viaje:iniciado"){
      mostrarAviso({
        emoji: "🟢",
        titulo: "¡El camión ya salió!",
        sub: "Sigue su recorrido en el mapa.",
      });
    }

    if(nombre === "viaje:en_destino"){
      mostrarAviso({
        emoji: "🏁",
        titulo: "El camión llegó a su destino",
        sub: "Espera la próxima salida.",
      });
    }

  });


  // ── Seleccion / mi parada / UI local ─────────────────────
  const [camionSel, setCamionSel] = useState<number | null>(null);
  const [miParada, setMiParada] = useState<MiParada | null>(null);
  const [verParadas, setVerParadas] = useState(false);
  const [nombreUsuario, setNombreUsuario] = useState("");
  const [permisoUbic, setPermisoUbic] = useState(false);

  const mapaRef = useRef<MapView>(null);
  const encuadradoRef = useRef(false);


  useEffect(() => {
    (async () => {
      const permiso = await Location.requestForegroundPermissionsAsync();
      setPermisoUbic(permiso.status === "granted");
      const guardada = await obtenerMiParada();
      if(guardada){ setMiParada(guardada); }
    })();
  }, []);


  useEffect(() => {
    const u = obtenerUsuarioActual();
    setNombreUsuario(u?.displayName || u?.email || "Estudiante");
    obtenerPerfil()
      .then((p) => { if(p?.nombre){ setNombreUsuario(p.nombre); } })
      .catch(() => {});
  }, []);


  // Encuadre inicial del mapa a la ruta (una sola vez)
  useEffect(() => {
    if(encuadradoRef.current){ return; }
    const todas = Object.values(paradasPorRuta).flat();
    if(todas.length > 1){
      encuadradoRef.current = true;
      setTimeout(() => {
        mapaRef.current?.fitToCoordinates(
          todas.map((p) => ({ latitude: p.latitud, longitude: p.longitud })),
          { edgePadding: { top: 260, right: 60, bottom: 260, left: 60 }, animated: false }
        );
      }, 500);
    }
  }, [paradasPorRuta]);


  function abrirPerfil(){
    Alert.alert(
      nombreUsuario || "Mi cuenta",
      obtenerUsuarioActual()?.email ?? "",
      [
        {
          text: "Cerrar sesión",
          style: "destructive",
          onPress: () => { cerrarSesion().catch(() => {}); },
        },
        { text: "Cancelar", style: "cancel" },
      ]
    );
  }

  async function elegirParada(p: Parada, rutaId: number){
    const r = rutas.find((x) => x.id === rutaId);
    if(!r){ return; }
    const nueva: MiParada = {
      ...p, rutaId: r.id, rutaNombre: r.nombre, rutaColor: r.color,
    };
    setMiParada(nueva);
    await guardarMiParada(nueva);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }

  async function quitarMiParada(){
    setMiParada(null);
    avisadoRef.current = false;
    await limpiarMiParada();
  }


  // ── Unidad protagonista del hero ─────────────────────────
  // La seleccionada por el usuario o, en automatico, la mas
  // relevante: con viaje abierto > en linea > primera.
  const prioridad = (c: any) => {
    const e = c.viaje?.estado;
    if(e === "en_ruta"){ return 0; }
    if(e === "esperando_salida"){ return 1; }
    if(e === "en_destino"){ return 2; }
    if(c.enLinea){ return 3; }
    return 4;
  };

  const principal =
    camiones.find((c) => c.id === camionSel) ??
    [...camiones].sort((a, b) => prioridad(a) - prioridad(b))[0] ??
    null;

  const vistaPrincipal = principal
    ? estadoVisibleUnidad(principal, ahoraLento)
    : null;

  const paradasPrincipal: Parada[] = principal
    ? paradasPorRuta[principal.ruta_id] ?? []
    : [];

  const alcanzadasPrincipal = principal
    ? paradasAlcanzadas(paradasPrincipal, principal.viaje, principal.ultimaParadaId)
    : new Set<number>();


  // ── ETA a mi parada (direccional) ────────────────────────
  let etaMiParada: { minutos: number; distancia: number; camion: any } | null = null;

  if(miParada){
    const ps = paradasPorRuta[miParada.rutaId] ?? [];
    for(const b of camiones.filter((c) => c.ruta_id === miParada.rutaId && c.enLinea)){
      const e = etaCamionAParada(b, ps, miParada.id);
      if(e && (etaMiParada === null || e.minutos < etaMiParada.minutos)){
        etaMiParada = { ...e, camion: b };
      }
    }
  }

  // Aviso: tu camión está por llegar
  useEffect(() => {
    const m = etaMiParada?.minutos;
    if(m == null){ avisadoRef.current = false; return; }
    if(m <= UMBRAL_AVISO && !avisadoRef.current){
      avisadoRef.current = true;
      mostrarAviso({
        emoji: "🚍",
        titulo: "¡Tu camión está por llegar!",
        sub: `Llega a ${miParada?.nombre} en ~${m} min`,
      });
    }else if(m > UMBRAL_AVISO + 1){
      avisadoRef.current = false;
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etaMiParada?.minutos]);




  // ── Carga / error ────────────────────────────────────────
  if(cargando){
    return (
      <View style={est.centro}>
        <StatusBar style="dark" />
        <ActivityIndicator size="large" color={C.brand} />
        <Text style={est.textoCarga}>Cargando Ruta Durango…</Text>
      </View>
    );
  }

  if(error){
    return (
      <View style={est.centro}>
        <StatusBar style="dark" />
        <Ionicons name="cloud-offline-outline" size={42} color={C.inkFaint} />
        <Text style={est.textoError}>{error}</Text>
        <Text style={est.textoErrorSub}>
          Revisa que el servidor esté encendido y en la misma red.
        </Text>
      </View>
    );
  }




  return (

    <View style={est.contenedor}>

      <StatusBar style="dark" />


      {/* ══════════ MAPA (protagonista) ══════════ */}
      <MapView
        ref={mapaRef}
        style={StyleSheet.absoluteFill}
        initialRegion={REGION_DEFAULT}
        showsUserLocation={permisoUbic}
        showsMyLocationButton={false}
        onPress={() => setCamionSel(null)}
      >

        {rutas.map((r) => {
          const ps = paradasPorRuta[r.id] ?? [];
          return (
            <Fragment key={"ruta-" + r.id}>

              {ps.length > 1 && (
                <Polyline
                  coordinates={ps.map((p) => ({ latitude: p.latitud, longitude: p.longitud }))}
                  strokeColor={r.color}
                  strokeWidth={4}
                />
              )}

              {ps.map((p) => (
                <MarcadorParada
                  key={"parada-" + p.id}
                  parada={p}
                  color={r.color}
                  esMia={miParada?.id === p.id}
                  onPress={() => elegirParada(p, r.id)}
                />
              ))}

            </Fragment>
          );
        })}


        {camiones.map((c) => {

          // Validacion estricta: numeros finitos, en rango y
          // nunca (0,0). Si no hay coordenada valida no se
          // dibuja el marcador (el camion sigue en el hero).
          if(!coordenadaValida(c.lat, c.lng)){ return null; }

          const vista = estadoVisibleUnidad(c, ahoraLento);
          const enVivo = c.enLinea && !vista.obsoleta;

          return (
            <MarcadorBus
              key={"bus-" + c.id}
              camion={c}
              seleccionado={camionSel === c.id}
              enVivo={enVivo}
              onPress={() => {
                setCamionSel(c.id);
                mapaRef.current?.animateCamera(
                  { center: { latitude: c.lat, longitude: c.lng } },
                  { duration: 350 }
                );
              }}
            />
          );

        })}

      </MapView>



      {/* ══════════ ARRIBA: marca + conexion + HERO ══════════ */}
      <SafeAreaView edges={["top"]} style={est.arriba} pointerEvents="box-none">

        <View style={est.header}>
          <View style={est.logo}>
            <Ionicons name="bus" size={17} color="#fff" />
          </View>
          <Text style={est.marca}>Ruta Durango</Text>
          <BarraConexion socketOk={socketOk} restFallo={restFallo} />
          <Pressable onPress={abrirPerfil} style={est.avatar} hitSlop={8}>
            <Text style={est.avatarTexto}>
              {(nombreUsuario.trim()[0] || "E").toUpperCase()}
            </Text>
          </Pressable>
        </View>


        {principal && vistaPrincipal && (
          <View style={est.heroWrap}>
            <TarjetaEstado unidad={principal} clave={vistaPrincipal.clave} />
          </View>
        )}


        {/* Incidente del autobus protagonista */}
        {principal?.incidente && (
          <View style={est.incidente}>
            <Ionicons name="warning" size={16} color="#fff" />
            <Text style={est.incidenteTexto} numberOfLines={2}>
              {INCIDENTES[principal.incidente.tipo] || "Incidente"}
              {principal.incidente.mensaje ? ` · ${principal.incidente.mensaje}` : ""}
            </Text>
          </View>
        )}


        {/* Aviso emergente */}
        {aviso && (
          <Animated.View
            style={[
              est.aviso,
              {
                opacity: animAviso,
                transform: [{ translateY: animAviso.interpolate({ inputRange: [0, 1], outputRange: [-16, 0] }) }],
              },
            ]}
          >
            <Text style={est.avisoEmoji}>{aviso.emoji}</Text>
            <View style={{ flex: 1 }}>
              <Text style={est.avisoTitulo}>{aviso.titulo}</Text>
              <Text style={est.avisoSub}>{aviso.sub}</Text>
            </View>
          </Animated.View>
        )}

      </SafeAreaView>



      {/* ══════════ ABAJO: proxima parada / paradas / GPS ══════════ */}
      <SafeAreaView edges={["bottom"]} style={est.abajo} pointerEvents="box-none">

        {/* Mi parada (chip compacto) */}
        {miParada && (
          <View style={est.miParada}>
            <Ionicons name="location" size={15} color={C.ok} />
            <Text style={est.miParadaTexto} numberOfLines={1}>
              {miParada.nombre}
              {etaMiParada ? `  ·  ~${etaMiParada.minutos} min` : ""}
            </Text>
            <Pressable onPress={quitarMiParada} hitSlop={8}>
              <Ionicons name="close-circle" size={19} color={C.inkFaint} />
            </Pressable>
          </View>
        )}


        {principal && vistaPrincipal?.clave === "en_ruta" && principal.siguienteParada && (
          <ProximaParada
            nombre={principal.siguienteParada}
            distancia={principal.distancia}
            minutos={principal.minutos}
          />
        )}


        {/* Paradas del viaje (expandible) + estado GPS */}
        {principal && (
          <View style={est.panelInferior}>

            {principal.viaje && paradasPrincipal.length > 0 && (
              <>
                <Pressable
                  onPress={() => setVerParadas(!verParadas)}
                  style={est.toggleParadas}
                >
                  <Ionicons name="git-commit-outline" size={16} color={C.brand} />
                  <Text style={est.toggleTexto}>
                    {verParadas ? "Ocultar paradas" : "Paradas del viaje"}
                  </Text>
                  <Ionicons
                    name={verParadas ? "chevron-down" : "chevron-up"}
                    size={16}
                    color={C.brand}
                  />
                </Pressable>

                {verParadas && (
                  <ListaParadas
                    paradas={paradasPrincipal}
                    direccion={principal.viaje.direccion}
                    alcanzadas={alcanzadasPrincipal}
                    siguienteId={principal.siguienteId}
                    noConfirmadas={
                      new Set<number>(principal.noConfirmadasIds ?? [])
                    }
                  />
                )}
              </>
            )}

            <View style={est.filaGps}>
              <EstadoGps segundosDesde={vistaPrincipal?.segundosDesde ?? null} />
              <Text style={est.nombreUnidad}>{principal.nombre}</Text>
            </View>

          </View>
        )}

      </SafeAreaView>



      {/* FAB: centrar en mi */}
      {permisoUbic && (
        <Pressable
          style={est.fab}
          onPress={async () => {
            try{
              const pos = await Location.getCurrentPositionAsync({});
              mapaRef.current?.animateCamera(
                { center: { latitude: pos.coords.latitude, longitude: pos.coords.longitude }, zoom: 15 },
                { duration: 500 }
              );
            }catch{}
          }}
        >
          <Ionicons name="locate" size={22} color={C.brand} />
        </Pressable>
      )}

    </View>

  );

}



const est = StyleSheet.create({

  contenedor: { flex: 1, backgroundColor: C.bg },

  centro: {
    flex: 1, justifyContent: "center", alignItems: "center",
    backgroundColor: C.bg, padding: 30, gap: 14,
  },
  textoCarga: { color: C.inkSoft, fontSize: 15 },
  textoError: { color: C.ink, fontSize: 16, fontWeight: "700", textAlign: "center" },
  textoErrorSub: { color: C.inkSoft, fontSize: 13, textAlign: "center" },

  paradaDot: {
    width: 13, height: 13, borderRadius: 7,
    backgroundColor: "#fff", borderWidth: 3,
  },


  // Arriba
  arriba: { position: "absolute", top: 0, left: 0, right: 0, paddingHorizontal: 14 },
  header: {
    flexDirection: "row", alignItems: "center", gap: 9,
    backgroundColor: "rgba(255,255,255,0.97)",
    borderRadius: 16, paddingVertical: 8, paddingHorizontal: 12,
    marginTop: 8,
    shadowColor: "#000", shadowOpacity: 0.1, shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 }, elevation: 4,
  },
  logo: {
    width: 32, height: 32, borderRadius: 10, backgroundColor: C.brand,
    alignItems: "center", justifyContent: "center",
  },
  marca: { flex: 1, fontSize: 16.5, fontWeight: "800", color: C.ink, letterSpacing: -0.3 },
  avatar: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: C.brandWash,
    alignItems: "center", justifyContent: "center",
    borderWidth: 1.5, borderColor: C.brand,
  },
  avatarTexto: { fontSize: 14.5, fontWeight: "800", color: C.brandDark },

  heroWrap: { marginTop: 10 },

  incidente: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: C.danger, borderRadius: 13,
    paddingVertical: 9, paddingHorizontal: 13, marginTop: 8,
  },
  incidenteTexto: { flex: 1, color: "#fff", fontSize: 13, fontWeight: "700" },

  aviso: {
    flexDirection: "row", alignItems: "center", gap: 12,
    marginTop: 10, backgroundColor: C.ok,
    borderRadius: 16, paddingVertical: 13, paddingHorizontal: 16,
    shadowColor: C.ok, shadowOpacity: 0.4, shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 }, elevation: 8,
  },
  avisoEmoji: { fontSize: 24 },
  avisoTitulo: { color: "#fff", fontSize: 15, fontWeight: "800" },
  avisoSub: { color: "rgba(255,255,255,0.9)", fontSize: 13, fontWeight: "600", marginTop: 1 },


  // Abajo
  abajo: {
    position: "absolute", bottom: 0, left: 0, right: 0,
    paddingHorizontal: 14, gap: 9, paddingBottom: 8,
  },

  miParada: {
    flexDirection: "row", alignItems: "center", gap: 7,
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.97)",
    borderRadius: 20, paddingVertical: 7, paddingHorizontal: 12,
    shadowColor: "#000", shadowOpacity: 0.1, shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 }, elevation: 3,
  },
  miParadaTexto: { fontSize: 13, fontWeight: "700", color: C.ink, maxWidth: 240 },

  panelInferior: {
    backgroundColor: "rgba(255,255,255,0.97)",
    borderRadius: 18, padding: 12,
    shadowColor: "#000", shadowOpacity: 0.14, shadowRadius: 12,
    shadowOffset: { width: 0, height: -2 }, elevation: 8,
  },
  toggleParadas: {
    flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 6, paddingVertical: 6, marginBottom: 4,
  },
  toggleTexto: { fontSize: 13.5, fontWeight: "800", color: C.brand },

  filaGps: {
    flexDirection: "row", alignItems: "center",
    justifyContent: "space-between", paddingTop: 6,
  },
  nombreUnidad: { fontSize: 12, fontWeight: "700", color: C.inkFaint },


  fab: {
    position: "absolute", right: 16, bottom: 170,
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: "#fff", alignItems: "center", justifyContent: "center",
    shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 }, elevation: 6,
  },

});
