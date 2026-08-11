// Lista de paradas del viaje en el ORDEN de la direccion
// (ida: 1→11, regreso: 11→1 — la decide el backend, nunca es
// circular). Estados: ✓ alcanzada · ● actual/proxima ·
// ~ no confirmada (el backend paso de largo sin evidencia) ·
// ○ pendiente.

import { ScrollView, StyleSheet, Text, View } from "react-native";

import { C } from "../estilos/paleta";

import { paradasEnOrdenDeViaje } from "../estado/viaje.estado";


type Parada = { id: number; nombre: string; orden: number };


export function ListaParadas({
  paradas,
  direccion,
  alcanzadas,
  siguienteId,
  noConfirmadas,
}: {
  paradas: Parada[];
  direccion: string | null;
  alcanzadas: Set<number>;
  siguienteId: number | null;
  noConfirmadas?: Set<number>;
}){

  const enOrden = paradasEnOrdenDeViaje(paradas, direccion) as Parada[];

  return (
    <ScrollView style={est.lista} nestedScrollEnabled>
      {enOrden.map((p, i) => {

        // "No confirmada" gana sobre "alcanzada": el rango por
        // orden incluye a las saltadas, pero de ellas NO hay
        // evidencia de paso (honestidad de datos).
        const noConf =
          !!noConfirmadas && noConfirmadas.has(p.id);
        const actual = siguienteId === p.id;
        const alcanzada =
          !noConf && !actual && alcanzadas.has(p.id);
        const ultima = i === enOrden.length - 1;

        return (
          <View key={p.id} style={est.fila}>

            <View style={est.columna}>
              <View
                style={[
                  est.nodo,
                  actual
                    ? { backgroundColor: C.brand }
                    : noConf
                      ? { backgroundColor: C.amber }
                      : alcanzada
                        ? { backgroundColor: C.ok }
                        : { backgroundColor: "#fff", borderWidth: 2, borderColor: C.line },
                ]}
              >
                <Text style={[est.simbolo, { color: actual || alcanzada || noConf ? "#fff" : C.inkFaint }]}>
                  {actual ? "●" : noConf ? "~" : alcanzada ? "✓" : "○"}
                </Text>
              </View>
              {!ultima && (
                <View
                  style={[
                    est.conector,
                    { backgroundColor: alcanzada ? C.ok : C.line },
                  ]}
                />
              )}
            </View>

            <View style={est.contenido}>
              <Text
                style={[
                  est.nombre,
                  actual && { color: C.brand, fontWeight: "800" },
                  (alcanzada || noConf) && !actual && { color: C.inkFaint },
                ]}
                numberOfLines={1}
              >
                {p.nombre}
              </Text>
              {actual && <Text style={est.etiquetaActual}>PRÓXIMA</Text>}
              {noConf && !actual && (
                <Text style={est.etiquetaNoConf}>NO CONFIRMADA</Text>
              )}
            </View>

          </View>
        );

      })}
    </ScrollView>
  );

}


const est = StyleSheet.create({

  lista: { maxHeight: 240 },

  fila: { flexDirection: "row", gap: 12 },

  columna: { alignItems: "center", width: 24 },
  nodo: {
    width: 24, height: 24, borderRadius: 12,
    alignItems: "center", justifyContent: "center",
  },
  simbolo: { fontSize: 12, fontWeight: "800" },
  conector: { width: 3, flex: 1, minHeight: 14, marginVertical: 2 },

  contenido: {
    flex: 1, flexDirection: "row", alignItems: "center",
    paddingBottom: 14, gap: 8,
  },
  nombre: { flex: 1, fontSize: 14.5, fontWeight: "600", color: C.ink },
  etiquetaActual: {
    fontSize: 10, fontWeight: "800", color: C.brand, letterSpacing: 0.5,
  },
  etiquetaNoConf: {
    fontSize: 10, fontWeight: "800", color: C.amber, letterSpacing: 0.5,
  },

});
