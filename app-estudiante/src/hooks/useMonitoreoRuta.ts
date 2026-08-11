// src/hooks/useMonitoreoRuta.ts
//
// MOTOR DE DATOS de la app estudiante (una sola fuente de
// verdad local, espejo del backend):
//
//   1) REST primero (estado inicial completo)
//   2) Socket.IO como mecanismo principal (rooms ruta:<id>)
//   3) Polling de respaldo: 30 s con socket / 10 s sin socket /
//      pausado en background (intervaloPolling)
//   4) Reconexion de socket o vuelta a foreground → resync REST
//      (nunca se asume haber recibido los eventos perdidos)
//
// Los eventos se aplican de forma IDEMPOTENTE con aplicarEvento
// (nucleo puro probado). Este hook se monta UNA vez (pantalla
// principal): listeners y timers unicos, con cleanup.

import { useCallback, useEffect, useRef, useState } from "react";

import { AppState } from "react-native";

import {
  obtenerRutas,
  obtenerParadasDeRuta,
  obtenerUnidades,
  obtenerUbicacionUnidad,
  obtenerEstimacionUnidad,
} from "../servicios/estudiante.servicio";

import {
  conectarSocketEstudiante,
  desconectarSocket,
} from "../servicios/socket.servicio";

import {
  camionDesdeRest,
  aplicarEvento,
  intervaloPolling,
} from "../estado/viaje.estado";


type Ruta = { id: number; nombre: string; color: string };

type Parada = {
  id: number; nombre: string; orden: number;
  latitud: number; longitud: number;
};


export function useMonitoreoRuta(
  alEventoSocket?: (nombre: string, datos: any) => void
){

  const [rutas, setRutas] = useState<Ruta[]>([]);
  const [paradasPorRuta, setParadasPorRuta] =
    useState<Record<number, Parada[]>>({});
  const [camiones, setCamiones] = useState<any[]>([]);

  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [socketOk, setSocketOk] = useState(false);
  const [restFallo, setRestFallo] = useState(false);
  const [enPrimerPlano, setEnPrimerPlano] = useState(true);

  // Tick LENTO (10 s): refresca "hace X"/obsolescencia sin
  // re-renderizar cada segundo (el cronometro tiene su propio
  // estado aislado en useCountdown).
  const [ahoraLento, setAhoraLento] = useState(Date.now());

  const socketPrevioRef = useRef(false);
  const alEventoRef = useRef(alEventoSocket);
  alEventoRef.current = alEventoSocket;


  // ── Hidratacion REST (inicial y fallback) ────────────────
  const resincronizar = useCallback(async () => {

    try{

      const unidades = await obtenerUnidades();

      const lista = await Promise.all(
        unidades.map(async (u: any) => {

          const [ubic, est] = await Promise.all([
            obtenerUbicacionUnidad(u.id).catch(() => null),
            obtenerEstimacionUnidad(u.id).catch(() => null),
          ]);

          const camion = camionDesdeRest(u, ubic, est, Date.now());

          if(camion){
            (camion as any).velocidadEstimada =
              est?.velocidad_estimada_kmh ?? null;
          }

          return camion;

        })
      );

      setCamiones(lista.filter(Boolean));
      setRestFallo(false);

    }catch{
      // Conservar el ultimo estado conocido; la UI avisa.
      setRestFallo(true);
    }

  }, []);


  // ── Carga inicial: REST PRIMERO, despues Socket.IO ───────
  useEffect(() => {

    let cancelado = false;

    (async () => {

      try{

        const rs: Ruta[] = await obtenerRutas();
        if(cancelado){ return; }
        setRutas(rs);

        const mapa: Record<number, Parada[]> = {};
        await Promise.all(
          rs.map(async (r) => {
            try{ mapa[r.id] = await obtenerParadasDeRuta(r.id); }
            catch{ mapa[r.id] = []; }
          })
        );
        if(cancelado){ return; }
        setParadasPorRuta(mapa);

        await resincronizar();
        if(cancelado){ return; }

        conectarSocketEstudiante(
          rs.map((r) => r.id),
          (nombre: string, datos: any) => {

            setCamiones((prev) =>
              aplicarEvento(prev, nombre, datos, Date.now())
            );

            alEventoRef.current?.(nombre, datos);

          },
          (conectado: boolean) => {

            // Deteccion de reconexion con ref (updater puro).
            if(!socketPrevioRef.current && conectado){
              resincronizar();
            }

            socketPrevioRef.current = conectado;

            setSocketOk(conectado);

          }
        );

      }catch(e: any){
        if(!cancelado){ setError(e.message); }
      }finally{
        if(!cancelado){ setCargando(false); }
      }

    })();

    return () => {
      cancelado = true;
      desconectarSocket();
    };

  }, [resincronizar]);


  // ── AppState: pausar en background, resync al volver ─────
  useEffect(() => {

    const sub = AppState.addEventListener("change", (s) => {

      const activo = s === "active";

      setEnPrimerPlano(activo);

      if(activo){
        // Nunca asumir que los timers corrieron suspendidos:
        // recuperar el estado real del backend.
        resincronizar();
      }

    });

    return () => sub.remove();

  }, [resincronizar]);


  // ── Polling de respaldo ──────────────────────────────────
  useEffect(() => {

    const ms = intervaloPolling(socketOk, enPrimerPlano);

    if(ms === null){ return; }

    const t = setInterval(resincronizar, ms);

    return () => clearInterval(t);

  }, [socketOk, enPrimerPlano, resincronizar]);


  // ── Tick lento (solo en foreground) ──────────────────────
  useEffect(() => {

    if(!enPrimerPlano){ return; }

    const t = setInterval(() => setAhoraLento(Date.now()), 10000);

    return () => clearInterval(t);

  }, [enPrimerPlano]);


  return {
    rutas,
    paradasPorRuta,
    camiones,
    cargando,
    error,
    socketOk,
    restFallo,
    ahoraLento,
    resincronizar,
  };

}
