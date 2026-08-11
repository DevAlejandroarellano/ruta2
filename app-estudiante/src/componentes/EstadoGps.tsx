// Estado de frescura del GPS (honestidad de datos):
//   🟢 GPS EN VIVO · hace 3 s
//   🟡 UBICACIÓN RECIENTE · hace 42 s
//   🔴 UBICACIÓN NO DISPONIBLE
// Nunca dice "en vivo" sin una actualizacion reciente.

import { StyleSheet, Text, View } from "react-native";

import { C } from "../estilos/paleta";

import { nivelGps } from "../estado/viaje.estado";


function formatearHace(seg: number | null){
  if(seg == null){ return ""; }
  if(seg < 60){ return "hace " + Math.round(seg) + " s"; }
  const min = Math.floor(seg / 60);
  if(min < 60){ return "hace " + min + " min"; }
  return "hace " + Math.floor(min / 60) + " h";
}


const NIVELES: Record<string, { emoji: string; texto: string; color: string }> = {
  en_vivo: { emoji: "🟢", texto: "GPS EN VIVO", color: C.ok },
  reciente: { emoji: "🟡", texto: "UBICACIÓN RECIENTE", color: C.amber },
  sin_ubicacion: { emoji: "🔴", texto: "UBICACIÓN NO DISPONIBLE", color: C.danger },
};


export function EstadoGps({
  segundosDesde,
}: {
  segundosDesde: number | null;
}){

  const nivel = NIVELES[nivelGps(segundosDesde)];

  return (
    <View style={est.fila}>
      <Text style={est.emoji}>{nivel.emoji}</Text>
      <Text style={[est.texto, { color: nivel.color }]}>
        {nivel.texto}
        {segundosDesde != null && nivel !== NIVELES.sin_ubicacion
          ? " · " + formatearHace(segundosDesde)
          : ""}
      </Text>
    </View>
  );

}


const est = StyleSheet.create({
  fila: { flexDirection: "row", alignItems: "center", gap: 7 },
  emoji: { fontSize: 11 },
  texto: { fontSize: 12, fontWeight: "800", letterSpacing: 0.4 },
});
