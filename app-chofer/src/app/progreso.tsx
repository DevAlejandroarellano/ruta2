import {
  useEffect,
  useState,
} from "react";

import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Pressable,
} from "react-native";

import { useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { obtenerParadasDeRuta } from "../servicios/rutas.servicio";
import { useGps } from "../contexto/gps.contexto";



const C = {
  brand: "#208AEF",
  bg: "#eef2f7",
  card: "#ffffff",
  ink: "#12233b",
  inkSoft: "#5b6b80",
  inkFaint: "#8595a8",
  line: "#e7edf4",
  ok: "#1f9d57",
  okWash: "#e5f5ec",
  warn: "#d98a12",
  danger: "#d1382c",
};


type Parada = { id: number; nombre: string; orden: number };



export default function Progreso(){


  const params = useLocalSearchParams<{
    rutaId?: string;
    colorRuta?: string;
    direccion?: string;
    origenId?: string;
  }>();
  const rutaId = Number(params.rutaId);
  const colorRuta = params.colorRuta || C.brand;

  // Direccion del viaje: define el ORDEN de la linea de tiempo
  // y como se reconstruyen las paradas alcanzadas.
  const direccion = params.direccion === "regreso" ? "regreso" : "ida";
  const origenId = Number(params.origenId) || null;

  const { info } = useGps();

  const [paradas, setParadas] = useState<Parada[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);



  useEffect(() => { cargar(); }, []);

  async function cargar(){
    try{
      setCargando(true);
      setError(null);
      const ps = await obtenerParadasDeRuta(rutaId);
      setParadas(ps);
    }catch(e: any){
      setError(e.message);
    }finally{
      setCargando(false);
    }
  }



  if(cargando){
    return (
      <View style={styles.centro}>
        <ActivityIndicator size="large" color={C.brand} />
        <Text style={styles.textoCarga}>Cargando paradas…</Text>
      </View>
    );
  }

  if(error){
    return (
      <View style={styles.centro}>
        <Ionicons name="alert-circle-outline" size={40} color={C.danger} />
        <Text style={styles.textoError}>{error}</Text>
        <Pressable onPress={cargar} style={styles.btnReintentar}>
          <Text style={styles.btnReintentarTexto}>Reintentar</Text>
        </Pressable>
      </View>
    );
  }


  // ------------------------------------------------------
  // Reconstruccion CONFIABLE de "alcanzadas" (por id y orden,
  // no por nombre): una parada esta alcanzada si queda entre
  // el ORIGEN del viaje y la parada anterior a la SIGUIENTE,
  // segun la direccion. Sobrevive a reinicios de la app porque
  // la siguiente parada viene del backend con cada ping.
  //   ida:     origen.orden  <= p.orden < siguiente.orden
  //   regreso: siguiente.orden < p.orden <= origen.orden
  // ------------------------------------------------------

  const ordenPorId = new Map(paradas.map((p) => [p.id, p.orden]));

  const ordenOrigen = origenId ? ordenPorId.get(origenId) ?? null : null;

  const ordenSiguiente =
    info.siguienteParadaId !== null
      ? ordenPorId.get(info.siguienteParadaId) ?? null
      : null;

  const estaAlcanzada = (p: Parada) => {

    if(ordenSiguiente === null){
      // Sin siguiente parada: si hay origen, todo el tramo del
      // viaje quedo recorrido (llego al destino).
      if(ordenOrigen === null){ return false; }
      return direccion === "ida"
        ? p.orden >= ordenOrigen
        : p.orden <= ordenOrigen;
    }

    if(direccion === "ida"){
      return (
        (ordenOrigen === null || p.orden >= ordenOrigen) &&
        p.orden < ordenSiguiente
      );
    }

    return (
      (ordenOrigen === null || p.orden <= ordenOrigen) &&
      p.orden > ordenSiguiente
    );

  };

  // Paradas que el backend salto SIN confirmar (quedan dentro
  // del rango "alcanzada" por orden, pero no hay evidencia de
  // paso: se pintan "~", nunca "✓").
  const noConfirmadas = new Set(info.noConfirmadasIds ?? []);

  // La linea de tiempo sigue la direccion real del viaje.
  const paradasVisibles =
    direccion === "regreso"
      ? [...paradas].reverse()
      : paradas;

  const totalAlcanzadas = paradas.filter(
    (p) => estaAlcanzada(p) && !noConfirmadas.has(p.id)
  ).length;



  return (

    <View style={styles.contenedor}>

      {/* Resumen */}
      <View style={styles.resumen}>
        <View style={[styles.puntoRuta, { backgroundColor: colorRuta }]} />
        <Text style={styles.resumenTexto}>
          {totalAlcanzadas} de {paradas.length} paradas alcanzadas
        </Text>
      </View>


      <ScrollView contentContainerStyle={styles.lista} showsVerticalScrollIndicator={false}>

        {paradasVisibles.map((p, i) => {

          const noConf = noConfirmadas.has(p.id);
          const esSiguiente = info.siguienteParadaId === p.id;
          const reached =
            estaAlcanzada(p) && !noConf && !esSiguiente;
          const esUltima = i === paradasVisibles.length - 1;

          return (

            <View key={p.id} style={styles.fila}>

              {/* Columna del timeline */}
              <View style={styles.timeline}>
                <View
                  style={[
                    styles.nodo,
                    esSiguiente
                      ? { backgroundColor: C.brand }
                      : noConf
                      ? { backgroundColor: C.warn }
                      : reached
                      ? { backgroundColor: C.ok }
                      : { backgroundColor: "#fff", borderWidth: 2, borderColor: C.line },
                  ]}
                >
                  {esSiguiente ? (
                    <Ionicons name="navigate" size={14} color="#fff" />
                  ) : noConf ? (
                    <Text style={styles.nodoTilde}>~</Text>
                  ) : reached ? (
                    <Ionicons name="checkmark" size={15} color="#fff" />
                  ) : (
                    <Text style={styles.nodoNum}>{p.orden}</Text>
                  )}
                </View>
                {!esUltima && (
                  <View
                    style={[
                      styles.conector,
                      { backgroundColor: reached ? C.ok : C.line },
                    ]}
                  />
                )}
              </View>

              {/* Contenido */}
              <View
                style={[
                  styles.paradaCard,
                  esSiguiente && styles.paradaSiguiente,
                ]}
              >
                <Text
                  style={[
                    styles.paradaNombre,
                    { color: (reached || noConf) && !esSiguiente ? C.inkSoft : C.ink },
                  ]}
                  numberOfLines={2}
                >
                  {p.nombre}
                </Text>

                {esSiguiente ? (
                  <Text style={[styles.etiqueta, { color: C.brand }]}>Próxima parada</Text>
                ) : noConf ? (
                  <Text style={[styles.etiqueta, { color: C.warn }]}>No confirmada</Text>
                ) : reached ? (
                  <Text style={[styles.etiqueta, { color: C.ok }]}>Alcanzada</Text>
                ) : (
                  <Text style={[styles.etiqueta, { color: C.inkFaint }]}>Pendiente</Text>
                )}
              </View>

            </View>

          );

        })}

        <View style={{ height: 20 }} />

      </ScrollView>

    </View>

  );

}



const styles = StyleSheet.create({

  contenedor: { flex: 1, backgroundColor: C.bg },

  centro: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: C.bg, gap: 14, padding: 30 },
  textoCarga: { color: C.inkSoft, fontSize: 15 },
  textoError: { color: C.ink, fontSize: 15, fontWeight: "600", textAlign: "center" },
  btnReintentar: { backgroundColor: C.brand, paddingVertical: 12, paddingHorizontal: 22, borderRadius: 11 },
  btnReintentarTexto: { color: "#fff", fontWeight: "700" },

  resumen: {
    flexDirection: "row", alignItems: "center", gap: 9,
    backgroundColor: "#fff", paddingVertical: 14, paddingHorizontal: 18,
    borderBottomWidth: 1, borderBottomColor: C.line,
  },
  puntoRuta: { width: 12, height: 12, borderRadius: 6 },
  resumenTexto: { fontSize: 15, fontWeight: "700", color: C.ink },

  lista: { padding: 18, paddingBottom: 0 },

  fila: { flexDirection: "row", gap: 14 },

  timeline: { alignItems: "center", width: 30 },
  nodo: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  nodoNum: { fontSize: 13, fontWeight: "800", color: C.inkFaint },
  nodoTilde: { fontSize: 15, fontWeight: "800", color: "#fff" },
  conector: { width: 3, flex: 1, minHeight: 22, marginVertical: 2 },

  paradaCard: {
    flex: 1, backgroundColor: "#fff", borderRadius: 14, padding: 14,
    marginBottom: 10, borderWidth: 1, borderColor: C.line,
  },
  paradaSiguiente: { borderColor: C.brand, borderWidth: 1.5, backgroundColor: "#f3f8fe" },
  paradaNombre: { fontSize: 15, fontWeight: "700" },
  etiqueta: { fontSize: 12, fontWeight: "700", marginTop: 3, textTransform: "uppercase", letterSpacing: 0.4 },

});
