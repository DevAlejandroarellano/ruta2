// Tarjeta HERO: responde de un vistazo "¿que esta pasando?".
//
// Estados (siempre texto + icono, nunca solo color):
//   esperando_salida → cuenta regresiva ENORME + trayecto
//   en_ruta          → EN RUTA + trayecto + direccion
//   en_destino       → ✓ LLEGO A <destino>
//   salida_cancelada → SALIDA CANCELADA
//   sin_salida       → autobus en servicio, sin salida
//   sin_informacion  → autobus fuera de servicio

import { StyleSheet, Text, View } from "react-native";

import { Ionicons } from "@expo/vector-icons";

import { C } from "../estilos/paleta";

import { Cronometro } from "./Cronometro";


function Trayecto({ viaje }: { viaje: any }){

  if(!viaje?.origen || !viaje?.destino){ return null; }

  const regreso = viaje.direccion === "regreso";

  return (
    <View style={est.trayecto}>
      <Text style={est.trayectoTexto} numberOfLines={1}>
        {viaje.origen.nombre}
        {"  →  "}
        {viaje.destino.nombre}
      </Text>
      <View style={est.chipDireccion}>
        <Ionicons
          name={regreso ? "arrow-back" : "arrow-forward"}
          size={12}
          color={C.brandDark}
        />
        <Text style={est.chipDireccionTexto}>
          {regreso ? "REGRESO" : "IDA"}
        </Text>
      </View>
    </View>
  );

}


export function TarjetaEstado({
  unidad,
  clave,
}: {
  unidad: any;
  clave: string;
}){


  if(clave === "esperando_salida" && unidad.viaje?.horaProgramadaSalida){
    return (
      <View style={[est.card, est.cardEspera]}>
        <View style={est.filaEstado}>
          <Ionicons name="time" size={16} color={C.amber} />
          <Text style={[est.estado, { color: C.amber }]}>SALIDA EN</Text>
        </View>
        <Cronometro
          saleEn={unidad.viaje.horaProgramadaSalida}
          style={est.cuentaGigante}
        />
        <Trayecto viaje={unidad.viaje} />
      </View>
    );
  }


  if(clave === "en_ruta"){
    return (
      <View style={[est.card, est.cardRuta]}>
        <View style={est.filaEstado}>
          <View style={est.puntoVivo} />
          <Text style={[est.estado, { color: C.ok }]}>EN RUTA</Text>
        </View>
        <Trayecto viaje={unidad.viaje} />
      </View>
    );
  }


  if(clave === "en_destino"){
    return (
      <View style={[est.card, est.cardRuta]}>
        <View style={est.filaEstado}>
          <Ionicons name="checkmark-circle" size={18} color={C.ok} />
          <Text style={[est.estado, { color: C.ok }]}>
            LLEGÓ A {unidad.viaje?.destino?.nombre?.toUpperCase() ?? "SU DESTINO"}
          </Text>
        </View>
        <Text style={est.subTexto}>
          Espera la próxima salida programada.
        </Text>
      </View>
    );
  }


  if(clave === "salida_cancelada"){
    return (
      <View style={[est.card, est.cardCancelada]}>
        <View style={est.filaEstado}>
          <Ionicons name="close-circle" size={18} color={C.danger} />
          <Text style={[est.estado, { color: C.danger }]}>SALIDA CANCELADA</Text>
        </View>
        <Text style={est.subTexto}>
          El chofer canceló la salida. Te avisaremos si programa otra.
        </Text>
      </View>
    );
  }


  if(clave === "sin_salida"){
    return (
      <View style={est.card}>
        <View style={est.filaEstado}>
          <Ionicons name="bus" size={17} color={C.inkSoft} />
          <Text style={[est.estado, { color: C.inkSoft }]}>EN SERVICIO</Text>
        </View>
        <Text style={est.subTexto}>
          Sin salida programada por ahora.
        </Text>
      </View>
    );
  }


  return (
    <View style={est.card}>
      <View style={est.filaEstado}>
        <Ionicons name="bus-outline" size={17} color={C.inkFaint} />
        <Text style={[est.estado, { color: C.inkFaint }]}>FUERA DE SERVICIO</Text>
      </View>
      <Text style={est.subTexto}>
        No hay un viaje activo en este momento.
      </Text>
    </View>
  );

}


const est = StyleSheet.create({

  card: {
    backgroundColor: "rgba(255,255,255,0.97)",
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 18,
    shadowColor: "#000",
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  cardEspera: { borderLeftWidth: 5, borderLeftColor: C.amber },
  cardRuta: { borderLeftWidth: 5, borderLeftColor: C.ok },
  cardCancelada: { borderLeftWidth: 5, borderLeftColor: C.danger },

  filaEstado: { flexDirection: "row", alignItems: "center", gap: 8 },
  estado: { fontSize: 13.5, fontWeight: "800", letterSpacing: 1.1 },

  puntoVivo: {
    width: 11, height: 11, borderRadius: 6, backgroundColor: C.ok,
  },

  cuentaGigante: {
    fontSize: 58,
    fontWeight: "800",
    color: C.ink,
    fontVariant: ["tabular-nums"],
    letterSpacing: -1.5,
    marginTop: 2,
    lineHeight: 64,
  },

  trayecto: { flexDirection: "row", alignItems: "center", gap: 9, marginTop: 6 },
  trayectoTexto: { flex: 1, fontSize: 14.5, fontWeight: "700", color: C.ink },
  chipDireccion: {
    flexDirection: "row", alignItems: "center", gap: 4,
    backgroundColor: C.brandWash, borderRadius: 12,
    paddingVertical: 4, paddingHorizontal: 9,
  },
  chipDireccionTexto: {
    fontSize: 11, fontWeight: "800", color: C.brandDark, letterSpacing: 0.5,
  },

  subTexto: { fontSize: 13.5, color: C.inkSoft, marginTop: 5 },

});
