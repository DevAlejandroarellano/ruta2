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

import { Ionicons } from "@expo/vector-icons";

import { obtenerHistorial } from "../servicios/chofer.servicio";



const C = {
  brand: "#208AEF",
  bg: "#eef2f7",
  card: "#ffffff",
  ink: "#12233b",
  inkSoft: "#5b6b80",
  inkFaint: "#8595a8",
  line: "#e7edf4",
  danger: "#d1382c",
};


const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];


function formatearFecha(iso: string){
  if(!iso){ return "—"; }
  const d = new Date(iso);
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()} · ${dos(d.getHours())}:${dos(d.getMinutes())}`;
}

function formatearDuracion(seg: number | null){
  if(seg == null || seg < 0){ return "—"; }
  const h = Math.floor(seg / 3600);
  const m = Math.floor((seg % 3600) / 60);
  if(h > 0){ return `${h} h ${m} min`; }
  return `${m} min`;
}



export default function Historial(){


  const [lista, setLista] = useState<any[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);


  useEffect(() => { cargar(); }, []);

  async function cargar(){
    try{
      setCargando(true);
      setError(null);
      const datos = await obtenerHistorial();
      setLista(datos);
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
        <Text style={styles.textoCarga}>Cargando historial…</Text>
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

  if(lista.length === 0){
    return (
      <View style={styles.centro}>
        <Ionicons name="time-outline" size={44} color={C.inkFaint} />
        <Text style={styles.vacioTitulo}>Aún no tienes recorridos</Text>
        <Text style={styles.vacioSub}>Aquí aparecerán tus recorridos finalizados.</Text>
      </View>
    );
  }



  return (

    <ScrollView style={styles.contenedor} contentContainerStyle={styles.lista} showsVerticalScrollIndicator={false}>

      <Text style={styles.encabezado}>
        {lista.length} {lista.length === 1 ? "recorrido" : "recorridos"}
      </Text>

      {lista.map((r) => (

        <View key={r.recorridoId} style={styles.card}>

          <View style={styles.cardTop}>
            <View style={[styles.puntoRuta, { backgroundColor: r.rutaColor || C.brand }]} />
            <Text style={styles.ruta} numberOfLines={1}>{r.rutaNombre}</Text>
            <View style={styles.duracionChip}>
              <Ionicons name="time-outline" size={13} color={C.brand} />
              <Text style={styles.duracionTexto}>{formatearDuracion(r.duracionSegundos)}</Text>
            </View>
          </View>

          <View style={styles.cardFila}>
            <Ionicons name="calendar-outline" size={15} color={C.inkFaint} />
            <Text style={styles.fecha}>{formatearFecha(r.fechaInicio)}</Text>
          </View>

          <View style={styles.cardFila}>
            <Ionicons name="bus-outline" size={15} color={C.inkFaint} />
            <Text style={styles.unidad}>{r.unidadNombre}</Text>
          </View>

        </View>

      ))}

      <View style={{ height: 20 }} />

    </ScrollView>

  );

}



const styles = StyleSheet.create({

  contenedor: { flex: 1, backgroundColor: C.bg },
  lista: { padding: 18 },

  centro: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: C.bg, gap: 12, padding: 30 },
  textoCarga: { color: C.inkSoft, fontSize: 15 },
  textoError: { color: C.ink, fontSize: 15, fontWeight: "600", textAlign: "center" },
  btnReintentar: { backgroundColor: C.brand, paddingVertical: 12, paddingHorizontal: 22, borderRadius: 11 },
  btnReintentarTexto: { color: "#fff", fontWeight: "700" },

  vacioTitulo: { fontSize: 17, fontWeight: "800", color: C.ink },
  vacioSub: { fontSize: 14, color: C.inkSoft, textAlign: "center" },

  encabezado: { fontSize: 13, fontWeight: "700", color: C.inkSoft, textTransform: "uppercase", letterSpacing: 0.6, marginBottom: 12, marginLeft: 4 },

  card: { backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: C.line, gap: 9 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 9 },
  puntoRuta: { width: 12, height: 12, borderRadius: 6 },
  ruta: { flex: 1, fontSize: 16, fontWeight: "800", color: C.ink },
  duracionChip: { flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: "#e4f0fd", paddingVertical: 5, paddingHorizontal: 10, borderRadius: 20 },
  duracionTexto: { fontSize: 13, fontWeight: "700", color: C.brand },

  cardFila: { flexDirection: "row", alignItems: "center", gap: 8 },
  fecha: { fontSize: 14, color: C.inkSoft, fontWeight: "500" },
  unidad: { fontSize: 14, color: C.inkSoft, fontWeight: "500" },

});
