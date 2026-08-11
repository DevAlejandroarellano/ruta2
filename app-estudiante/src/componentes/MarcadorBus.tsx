// Marcador del autobus en el mapa.
//
// Correccion del bug de campo 2026-08-09 (bus invisible en
// Android fisico): el raster del marker se controla con
// useRasterBreve — activo un instante tras montar y tras cada
// cambio VISUAL (vivo/gris, seleccion, incidente), congelado el
// resto del tiempo (anti-parpadeo/CPU, hallazgo C7).
//
// MOVIMIENTO SUAVE (solo visual): la coordenada se anima con
// AnimatedRegion entre la posicion anterior y la nueva REAL.
// La fuente de verdad SIEMPRE es camion.lat/lng (la ultima
// coordenada real del backend): la animacion no toca estado,
// ni historial, ni ETA, ni deteccion de paradas. Si el salto es
// grande (resync/teleport) NO se interpola: el marcador salta
// directo — animarlo inventaria un trayecto que no ocurrio.

import { useEffect, useRef } from "react";

import { StyleSheet, Text, View } from "react-native";

import { AnimatedRegion, MarkerAnimated } from "react-native-maps";

import { C } from "../estilos/paleta";

import { useRasterBreve } from "../hooks/useRasterBreve";


// Por encima de este salto el marcador NO se anima (salta
// directo a la coordenada real).
const SALTO_MAXIMO_ANIMADO_METROS = 500;

// Menor que el intervalo real de pings (4 s): el marcador pasa
// la mayor parte del tiempo QUIETO sobre la coordenada real.
const DURACION_ANIMACION_MS = 800;


function distanciaMetros(
  la1: number, lo1: number, la2: number, lo2: number
){
  const R = 6371000;
  const r = (g: number) => (g * Math.PI) / 180;
  const dLa = r(la2 - la1);
  const dLo = r(lo2 - lo1);
  const a =
    Math.sin(dLa / 2) ** 2 +
    Math.cos(r(la1)) * Math.cos(r(la2)) * Math.sin(dLo / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}


export function MarcadorBus({
  camion,
  seleccionado,
  enVivo,
  onPress,
}: {
  camion: any;
  seleccionado: boolean;
  enVivo: boolean;
  onPress: () => void;
}){

  const lat = camion.lat as number;
  const lng = camion.lng as number;

  // Raster activo solo mientras el CONTENIDO visual cambia.
  const rasterizando = useRasterBreve([
    enVivo,
    seleccionado,
    camion.incidente?.tipo ?? null,
    camion.color ?? null,
  ]);


  // Posicion animada (visual). Nace en la primera coordenada
  // real y persigue camion.lat/lng en cada actualizacion.
  const coordRef = useRef(
    new AnimatedRegion({
      latitude: lat,
      longitude: lng,
      latitudeDelta: 0,
      longitudeDelta: 0,
    })
  );

  const previaRef = useRef({ lat, lng });

  useEffect(() => {

    const previa = previaRef.current;

    if(previa.lat === lat && previa.lng === lng){ return; }

    const salto = distanciaMetros(previa.lat, previa.lng, lat, lng);

    previaRef.current = { lat, lng };

    if(salto > SALTO_MAXIMO_ANIMADO_METROS){

      // Resync / salto grande: posicion real directa.
      coordRef.current.setValue({
        latitude: lat,
        longitude: lng,
        latitudeDelta: 0,
        longitudeDelta: 0,
      });

      return;

    }

    coordRef.current
      .timing({
        latitude: lat,
        longitude: lng,
        duration: DURACION_ANIMACION_MS,
        useNativeDriver: false,
      } as any)
      .start();

  }, [lat, lng]);


  return (

    <MarkerAnimated
      coordinate={coordRef.current as any}
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={rasterizando}
      onPress={onPress}
    >

      <View
        style={[
          est.burbuja,
          {
            backgroundColor: enVivo ? (camion.color ?? C.brand) : C.gris,
            borderColor: camion.incidente ? C.danger : "#fff",
            transform: [{ scale: seleccionado ? 1.15 : 1 }],
          },
        ]}
      >
        <Text style={est.emoji}>
          {camion.incidente ? "⚠️" : "🚍"}
        </Text>
      </View>

    </MarkerAnimated>

  );

}


const est = StyleSheet.create({

  burbuja: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: "center", justifyContent: "center",
    borderWidth: 3,
    shadowColor: "#000", shadowOpacity: 0.3, shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 }, elevation: 5,
  },

  emoji: { fontSize: 18 },

});
