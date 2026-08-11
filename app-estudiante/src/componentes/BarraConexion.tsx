// Estado de conexion, discreto (sin errores tecnicos):
//   · En vivo        (socket conectado)
//   ↻ Reconectando…  (socket caido, REST funcionando)
//   ✕ Sin conexión   (tampoco responde REST)

import { StyleSheet, Text, View } from "react-native";

import { C } from "../estilos/paleta";


export function BarraConexion({
  socketOk,
  restFallo,
}: {
  socketOk: boolean;
  restFallo: boolean;
}){

  const [texto, color, fondo] = socketOk
    ? ["· En vivo", C.ok, C.okWash]
    : restFallo
      ? ["✕ Sin conexión", "#fff", C.danger]
      : ["↻ Reconectando…", C.amber, C.amberWash];

  return (
    <View style={[est.pill, { backgroundColor: fondo }]}>
      <Text style={[est.texto, { color }]}>{texto}</Text>
    </View>
  );

}


const est = StyleSheet.create({
  pill: {
    borderRadius: 20,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  texto: { fontSize: 11.5, fontWeight: "800" },
});
