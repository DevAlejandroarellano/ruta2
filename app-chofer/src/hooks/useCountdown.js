// src/hooks/useCountdown.js
//
// Cronometros sincronizados con el SERVIDOR para la app del
// chofer (misma arquitectura validada en app-estudiante):
//
//   useCountdown(horaIso)    → cuenta REGRESIVA hasta la salida
//   useTranscurrido(horaIso) → cuenta ASCENDENTE desde el inicio
//                              real del viaje (EN RUTA)
//
// El valor vive en ESTADO de React → el render es puro y el
// React Compiler no puede congelar el contador (la causa raiz
// del bug era llamar restanteHasta()/transcurridoDesde(),
// impuras, directamente en el cuerpo del render).
//
// Fuente de verdad intacta: horaProgramadaSalida /
// horaInicioReal + horaServidor (offset). El intervalo local
// es SOLO representacion visual; nada se persiste localmente.


import { useEffect, useState } from "react";

import {
  restanteHasta,
  transcurridoDesde,
} from "../servicios/tiempo.servicio";

import { crearCronometro } from "../nucleo/cronometro";


// Cuenta regresiva. Se reinicia si cambia la hora (cambio de
// salida) y se limpia al desmontar o al quedar horaIso en null
// (cancelacion, salir ahora, transicion a EN RUTA).
export function useCountdown(horaIso){

  const [restanteMs, setRestanteMs] = useState(
    () => restanteHasta(horaIso)
  );

  useEffect(() => {

    if(!horaIso){
      setRestanteMs(0);
      return;
    }

    const cronometro = crearCronometro(
      () => restanteHasta(horaIso),
      setRestanteMs
    );

    cronometro.iniciar();

    return () => cronometro.detener();

  }, [horaIso]);

  return restanteMs;

}


// Cuenta ascendente (duracion del viaje EN RUTA).
export function useTranscurrido(horaIso){

  const [transcurridoMs, setTranscurridoMs] = useState(
    () => transcurridoDesde(horaIso)
  );

  useEffect(() => {

    if(!horaIso){
      setTranscurridoMs(0);
      return;
    }

    setTranscurridoMs(transcurridoDesde(horaIso));

    const t = setInterval(
      () => setTranscurridoMs(transcurridoDesde(horaIso)),
      1000
    );

    return () => clearInterval(t);

  }, [horaIso]);

  return transcurridoMs;

}
