// Tarjeta de proxima parada (solo EN RUTA).
// Distancia y ETA vienen del backend; si faltan, no se inventan.

import { StyleSheet, Text, View } from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { C } from "../estilos/paleta";


function formatearDistancia(m: number | null){
  if(m == null){ return null; }
  return m >= 1000 ? (m / 1000).toFixed(1) + " km" : Math.round(m) + " m";
}


export function ProximaParada({
  nombre,
  distancia,
  minutos,
}: {
  nombre: string;
  distancia: number | null;
  minutos: number | null;
}){

  const dist = formatearDistancia(distancia);

  return (
    <View style={est.card}>
      <View style={est.icono}>
        <Ionicons name="flag" size={19} color="#fff" />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={est.etiqueta}>PRÓXIMA PARADA</Text>
        <Text style={est.nombre} numberOfLines={1}>{nombre}</Text>
        {dist && <Text style={est.distancia}>a {dist}</Text>}
      </View>
      {minutos != null && (
        <View style={est.eta}>
          <Text style={est.etaNum} allowFontScaling={false}>{minutos}</Text>
          <Text style={est.etaLabel}>min</Text>
        </View>
      )}
    </View>
  );

}


const est = StyleSheet.create({

  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: C.brand,
    borderRadius: 18,
    padding: 14,
    shadowColor: C.brand,
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 5,
  },
  icono: {
    width: 40, height: 40, borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.22)",
    alignItems: "center", justifyContent: "center",
  },
  etiqueta: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 10.5, fontWeight: "800", letterSpacing: 1,
  },
  nombre: { color: "#fff", fontSize: 18, fontWeight: "800", marginTop: 1 },
  distancia: { color: "rgba(255,255,255,0.9)", fontSize: 12.5, marginTop: 1 },
  eta: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.18)",
    borderRadius: 13,
    paddingVertical: 7, paddingHorizontal: 13,
  },
  etaNum: {
    color: "#fff", fontSize: 22, fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },
  etaLabel: { color: "rgba(255,255,255,0.85)", fontSize: 10.5, fontWeight: "700" },

});
