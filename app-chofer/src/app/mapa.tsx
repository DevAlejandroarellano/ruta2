import {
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
} from "react-native";

import MapView, {
  Marker,
  Polyline,
} from "react-native-maps";

import * as Location from "expo-location";

import {
  useLocalSearchParams,
} from "expo-router";

import {
  obtenerParadasDeRuta,
} from "../servicios/rutas.servicio";

import {
  useGps,
} from "../contexto/gps.contexto";

import {
  Ionicons,
} from "@expo/vector-icons";



const C = {
  brand: "#208AEF",
  bg: "#eef2f7",
  ink: "#12233b",
  inkSoft: "#5b6b80",
  danger: "#c0392b",
  ok: "#1f9d57",
};



// Próxima parada en verde; el resto, color de la ruta
const COLOR_SIGUIENTE = C.ok;



function formatearDistancia(
  metros: number | null
){

  if(metros == null){

    return "";

  }


  if(metros >= 1000){

    return (metros / 1000).toFixed(1) + " km";

  }


  return Math.round(metros) + " m";

}



type Parada = {
  id: number;
  nombre: string;
  orden: number;
  latitud: number;
  longitud: number;
};



// Región que encuadra todas las paradas
function regionDeParadas(
  paradas: Parada[]
){

  const lats = paradas.map((p) => p.latitud);

  const lngs = paradas.map((p) => p.longitud);


  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);


  return {

    latitude:
      (minLat + maxLat) / 2,

    longitude:
      (minLng + maxLng) / 2,

    latitudeDelta:
      Math.max((maxLat - minLat) * 1.5, 0.02),

    longitudeDelta:
      Math.max((maxLng - minLng) * 1.5, 0.02),

  };

}



export default function Mapa(){


  const params =
    useLocalSearchParams<{
      rutaId?: string;
      colorRuta?: string;
    }>();


  const rutaId =
    Number(params.rutaId);


  const colorRuta =
    params.colorRuta || C.brand;


  const { info } = useGps();



  const [paradas, setParadas] =
    useState<Parada[]>([]);


  const [cargando, setCargando] =
    useState(true);


  const [error, setError] =
    useState<string | null>(null);


  const [permisoUbicacion, setPermisoUbicacion] =
    useState(false);


  const mapaRef =
    useRef<MapView>(null);




  useEffect(() => {

    cargar();

  }, []);



  async function cargar(){


    try{


      setCargando(true);

      setError(null);



      // Permiso para mostrar el punto azul del chofer
      const permiso =
        await Location.requestForegroundPermissionsAsync();

      setPermisoUbicacion(
        permiso.status === "granted"
      );



      const datos =
        await obtenerParadasDeRuta(rutaId);



      if(datos.length === 0){

        setError("Esta ruta no tiene paradas con coordenadas.");

      }


      setParadas(datos);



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

        <Text style={styles.textoCarga}>
          Cargando mapa de la ruta…
        </Text>

      </View>

    );

  }



  if(error){

    return (

      <View style={styles.centro}>

        <Text style={styles.error}>
          ⚠️ {error}
        </Text>

        <Pressable onPress={cargar} style={styles.btnReintentar}>
          <Text style={styles.btnReintentarTexto}>
            Reintentar
          </Text>
        </Pressable>

      </View>

    );

  }



  return (

    <View style={styles.contenedor}>


      <MapView
        ref={mapaRef}
        style={styles.mapa}
        initialRegion={regionDeParadas(paradas)}
        showsUserLocation={permisoUbicacion}
        showsMyLocationButton={permisoUbicacion}
        onMapReady={() => {

          if(paradas.length > 1){

            mapaRef.current?.fitToCoordinates(

              paradas.map((p) => ({
                latitude: p.latitud,
                longitude: p.longitud,
              })),

              {
                edgePadding: {
                  top: 70,
                  right: 70,
                  bottom: 70,
                  left: 70,
                },
                animated: true,
              }

            );

          }

        }}
      >


        {/* Línea de la ruta */}
        <Polyline
          coordinates={paradas.map((p) => ({
            latitude: p.latitud,
            longitude: p.longitud,
          }))}
          strokeColor={colorRuta}
          strokeWidth={4}
        />



        {/* Paradas */}
        {paradas.map((p) => (

          <Marker
            key={p.id}
            coordinate={{
              latitude: p.latitud,
              longitude: p.longitud,
            }}
            title={p.orden + ". " + p.nombre}
            description={
              p.id === info.siguienteParadaId
                ? "Próxima parada"
                : undefined
            }
            pinColor={
              p.id === info.siguienteParadaId
                ? COLOR_SIGUIENTE
                : colorRuta
            }
          />

        ))}


      </MapView>



      {/* Banner de próxima parada (durante el recorrido) */}
      {info.siguienteParadaNombre && (

        <View style={styles.proximaBanner}>

          <View style={styles.proximaIcono}>
            <Ionicons name="flag" size={17} color="#fff" />
          </View>

          <View style={styles.proximaTextos}>

            <Text style={styles.proximaLabel}>
              PRÓXIMA PARADA
            </Text>

            <Text style={styles.proximaNombre} numberOfLines={1}>
              {info.siguienteParadaNombre}
            </Text>

          </View>


          {info.distanciaSiguiente != null && (

            <Text style={styles.proximaDist}>
              {formatearDistancia(info.distanciaSiguiente)}
            </Text>

          )}

        </View>

      )}



      {/* Resumen flotante */}
      <View style={styles.resumen}>

        <Ionicons name="bus" size={16} color={colorRuta} />

        <Text style={styles.resumenTexto}>
          {paradas.length} paradas en esta ruta
        </Text>

      </View>


    </View>

  );

}



const styles = StyleSheet.create({

  contenedor: {
    flex: 1,
    backgroundColor: C.bg,
  },

  mapa: {
    flex: 1,
  },

  centro: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: C.bg,
    padding: 30,
    gap: 14,
  },

  textoCarga: {
    color: C.inkSoft,
    fontSize: 15,
  },

  error: {
    color: C.danger,
    fontSize: 15,
    textAlign: "center",
    fontWeight: "600",
  },

  btnReintentar: {
    backgroundColor: C.brand,
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 11,
  },

  btnReintentarTexto: {
    color: "#fff",
    fontWeight: "700",
  },

  proximaBanner: {
    position: "absolute",
    top: 14,
    left: 14,
    right: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#ffffff",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 14,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 5,
  },

  proximaIcono: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: C.ok,
    alignItems: "center",
    justifyContent: "center",
  },

  proximaTextos: {
    flex: 1,
  },

  proximaLabel: {
    color: C.inkSoft,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.8,
  },

  proximaNombre: {
    color: C.ink,
    fontSize: 16,
    fontWeight: "800",
    marginTop: 1,
  },

  proximaDist: {
    color: C.ok,
    fontSize: 17,
    fontWeight: "800",
    fontVariant: ["tabular-nums"],
  },

  resumen: {
    position: "absolute",
    bottom: 20,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    backgroundColor: "#fff",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 24,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },

  puntoRuta: {
    width: 11,
    height: 11,
    borderRadius: 6,
  },

  resumenTexto: {
    color: C.ink,
    fontWeight: "600",
    fontSize: 14,
  },

});
