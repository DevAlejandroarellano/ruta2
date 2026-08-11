// src/hooks/useCountdown.js
//
// Cuenta regresiva sincronizada con el SERVIDOR.
//
//   const restanteMs = useCountdown(horaProgramadaSalidaIso);
//
// - El valor vive en ESTADO de React → el render es puro y el
//   React Compiler puede memoizar sin congelar el contador
//   (correccion del bug: antes el JSX llamaba directamente a
//   restanteHasta(), impuro, y el compilador cacheaba el texto).
// - Un solo intervalo por salida; se reinicia si cambia la hora
//   (salida:actualizada) y se limpia al desmontar o cancelar.
// - La FUENTE DE VERDAD sigue siendo horaProgramadaSalida +
//   horaServidor (offset); el intervalo es solo representacion.


import { useEffect, useState } from "react";

import { restanteHasta } from "../servicios/tiempo.servicio";

import { crearCronometro } from "../nucleo/cronometro";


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
