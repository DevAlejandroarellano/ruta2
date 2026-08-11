// src/contexto/gps.contexto.tsx
//
// Estado del GPS en vivo, compartido entre la pantalla principal
// y el mapa. Se alimenta de los eventos que emite gps.servicio
// (ubicacion / enviado / error) e incluye el "seguimiento" que
// devuelve el backend: próxima parada, distancia, parada alcanzada.


import {
  createContext,
  useCallback,
  useContext,
  useState,
  ReactNode,
} from "react";



// Distancia entre dos coordenadas en metros (fórmula de Haversine)
function distanciaMetros(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
){

  const R = 6371000;

  const rad = (g: number) => (g * Math.PI) / 180;

  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) *
      Math.cos(rad(lat2)) *
      Math.sin(dLon / 2) ** 2;

  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

}



export type InfoGps = {
  lat: number | null;
  lng: number | null;
  precision: number | null;
  horaUbicacion: number | null;
  horaEnvio: number | null;
  enviados: number;
  error: string | null;

  siguienteParadaId: number | null;
  siguienteParadaNombre: string | null;
  distanciaSiguiente: number | null;
  paradaAlcanzadaNombre: string | null;

  // Paradas del viaje que el backend salto SIN confirmar
  // (ventana N+2..N+3): se pintan "~", nunca "✓".
  noConfirmadasIds: number[];

  // Señal de llegada: cambia (nuevo "en") cada vez que el chofer
  // alcanza una parada. La UI reacciona a este cambio.
  llegada: { nombre: string; en: number } | null;

  // Acumulados del recorrido (para el resumen final)
  distanciaTotal: number;
  paradasAlcanzadas: string[];
};



export const GPS_INICIAL: InfoGps = {
  lat: null,
  lng: null,
  precision: null,
  horaUbicacion: null,
  horaEnvio: null,
  enviados: 0,
  error: null,

  siguienteParadaId: null,
  siguienteParadaNombre: null,
  distanciaSiguiente: null,
  paradaAlcanzadaNombre: null,

  noConfirmadasIds: [],

  llegada: null,

  distanciaTotal: 0,
  paradasAlcanzadas: [],
};



type ContextoGps = {
  info: InfoGps;
  actualizar: (evento: any) => void;
  reiniciar: () => void;
};



const GpsContext =
  createContext<ContextoGps | null>(null);



export function GpsProvider({
  children,
}: {
  children: ReactNode;
}){


  const [info, setInfo] =
    useState<InfoGps>(GPS_INICIAL);



  const actualizar =
    useCallback((evento: any) => {


      setInfo((prev) => {


        if(evento.tipo === "ubicacion"){

          const nLat = evento.coords.latitude;
          const nLng = evento.coords.longitude;

          // Acumular distancia, ignorando ruido GPS (<2 m) y
          // saltos irreales (>1 km entre lecturas)
          let sumar = 0;

          if(prev.lat !== null && prev.lng !== null){

            const d = distanciaMetros(
              prev.lat,
              prev.lng,
              nLat,
              nLng
            );

            if(d >= 2 && d <= 1000){
              sumar = d;
            }

          }

          return {
            ...prev,
            lat: nLat,
            lng: nLng,
            precision: evento.coords.accuracy,
            horaUbicacion: evento.hora,
            distanciaTotal: prev.distanciaTotal + sumar,
          };

        }


        if(evento.tipo === "enviado"){

          const s = evento.seguimiento;

          // El backend solo devuelve parada_alcanzada en la
          // actualización exacta en que se llega → es una señal de
          // llegada de una sola vez.
          const llegoAParada =
            s?.parada_alcanzada?.nombre;

          return {
            ...prev,
            enviados: prev.enviados + 1,
            horaEnvio: evento.hora,
            error: null,

            siguienteParadaId:
              s?.siguiente_parada?.id ??
              prev.siguienteParadaId,

            siguienteParadaNombre:
              s?.siguiente_parada?.nombre ??
              prev.siguienteParadaNombre,

            distanciaSiguiente:
              s?.distancia_siguiente_parada_metros ??
              prev.distanciaSiguiente,

            paradaAlcanzadaNombre:
              llegoAParada ??
              prev.paradaAlcanzadaNombre,

            // Estado OFICIAL acumulado por el backend para el
            // viaje abierto (vacio si no hubo saltos).
            noConfirmadasIds:
              evento.recorrido?.paradas_no_confirmadas ??
              prev.noConfirmadasIds,

            llegada:
              llegoAParada
                ? { nombre: llegoAParada, en: evento.hora }
                : prev.llegada,

            paradasAlcanzadas:
              llegoAParada
                ? [...prev.paradasAlcanzadas, llegoAParada]
                : prev.paradasAlcanzadas,
          };

        }


        if(evento.tipo === "error"){

          return {
            ...prev,
            error: evento.mensaje,
          };

        }


        return prev;

      });


    }, []);



  const reiniciar =
    useCallback(() => {

      setInfo(GPS_INICIAL);

    }, []);



  return (

    <GpsContext.Provider
      value={{
        info,
        actualizar,
        reiniciar,
      }}
    >

      {children}

    </GpsContext.Provider>

  );

}



export function useGps(){


  const ctx =
    useContext(GpsContext);


  if(!ctx){

    throw new Error(
      "useGps debe usarse dentro de GpsProvider"
    );

  }


  return ctx;

}
