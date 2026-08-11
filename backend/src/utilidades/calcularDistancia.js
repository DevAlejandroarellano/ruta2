const RADIO_TIERRA_METROS = 6371000;


const convertirARadianes = (grados) => {
  return grados * (Math.PI / 180);
};


const coordenadaValida = (
  latitud,
  longitud
) => {
  return (
    Number.isFinite(latitud) &&
    Number.isFinite(longitud) &&
    latitud >= -90 &&
    latitud <= 90 &&
    longitud >= -180 &&
    longitud <= 180
  );
};


const calcularDistanciaMetros = (
  latitudOrigen,
  longitudOrigen,
  latitudDestino,
  longitudDestino
) => {
  const latOrigen = Number(
    latitudOrigen
  );

  const lonOrigen = Number(
    longitudOrigen
  );

  const latDestino = Number(
    latitudDestino
  );

  const lonDestino = Number(
    longitudDestino
  );


  if (
    !coordenadaValida(
      latOrigen,
      lonOrigen
    ) ||
    !coordenadaValida(
      latDestino,
      lonDestino
    )
  ) {
    throw new Error(
      "Coordenadas no válidas para calcular distancia"
    );
  }


  const latitudOrigenRad =
    convertirARadianes(
      latOrigen
    );

  const latitudDestinoRad =
    convertirARadianes(
      latDestino
    );


  const diferenciaLatitud =
    convertirARadianes(
      latDestino - latOrigen
    );

  const diferenciaLongitud =
    convertirARadianes(
      lonDestino - lonOrigen
    );


  const a =
    Math.sin(
      diferenciaLatitud / 2
    ) ** 2 +
    Math.cos(
      latitudOrigenRad
    ) *
      Math.cos(
        latitudDestinoRad
      ) *
      Math.sin(
        diferenciaLongitud / 2
      ) ** 2;


  const c =
    2 *
    Math.atan2(
      Math.sqrt(a),
      Math.sqrt(1 - a)
    );


  const distanciaMetros =
    RADIO_TIERRA_METROS * c;


  return Math.round(
    distanciaMetros
  );
};


module.exports = {
  calcularDistanciaMetros,
};