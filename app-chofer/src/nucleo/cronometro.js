// src/nucleo/cronometro.js
//
// NUCLEO PURO del cronometro (sin React): un unico intervalo,
// tick inmediato al iniciar, se detiene solo en 00:00, nunca
// entrega negativos y es idempotente (iniciar dos veces no
// duplica intervalos). Probado con fake timers en jest.
//
// El hook useCountdown lo envuelve y coloca el valor en ESTADO
// de React: esa es la correccion del bug del contador congelado
// (con el React Compiler, el render debe ser puro y depender de
// estado; nunca de lecturas impuras de tiempo hechas en el JSX).


export function crearCronometro(obtenerRestanteMs, alCambiar){

  let intervalo = null;

  const detener = () => {
    if(intervalo !== null){
      clearInterval(intervalo);
      intervalo = null;
    }
  };

  const tick = () => {
    const restante = Math.max(0, obtenerRestanteMs());

    alCambiar(restante);

    if(restante <= 0){
      detener();
    }
  };

  const iniciar = () => {
    detener();               // idempotente: jamas dos intervalos
    tick();                  // valor correcto INMEDIATAMENTE
    if(intervalo === null && obtenerRestanteMs() > 0){
      intervalo = setInterval(tick, 1000);
    }
  };

  const activo = () => intervalo !== null;

  return { iniciar, detener, activo };

}


// Formato MM:SS (o H:MM:SS si aplica), nunca negativo.
export function formatearCuenta(ms){

  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const dos = (n) => String(n).padStart(2, "0");

  return h > 0 ? `${h}:${dos(m)}:${dos(s)}` : `${dos(m)}:${dos(s)}`;

}
