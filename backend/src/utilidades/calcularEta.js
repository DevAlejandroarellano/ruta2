const VELOCIDAD_ESTIMADA_KMH = 25;


const calcularTiempoEstimadoMinutos = (
  distanciaMetros,
  velocidadKmh = VELOCIDAD_ESTIMADA_KMH
) => {
  const distancia =
    Number(
      distanciaMetros
    );

  const velocidad =
    Number(
      velocidadKmh
    );


  if (
    !Number.isFinite(distancia) ||
    distancia < 0
  ) {
    throw new Error(
      "Distancia no válida para calcular ETA"
    );
  }


  if (
    !Number.isFinite(velocidad) ||
    velocidad <= 0
  ) {
    throw new Error(
      "Velocidad no válida para calcular ETA"
    );
  }


  if (distancia === 0) {
    return 0;
  }


  const distanciaKilometros =
    distancia / 1000;


  const tiempoHoras =
    distanciaKilometros /
    velocidad;


  const tiempoMinutos =
    tiempoHoras * 60;


  return Math.ceil(
    tiempoMinutos
  );
};


module.exports = {
  VELOCIDAD_ESTIMADA_KMH,
  calcularTiempoEstimadoMinutos,
};