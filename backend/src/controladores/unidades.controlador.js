const unidadesServicio = require(
  "../servicios/unidades.servicio"
);


// =========================================================
// VALIDAR ID DE UNIDAD
// =========================================================

const obtenerUnidadId = (
  valor
) => {
  if (
    valor === null ||
    valor === undefined ||
    valor === ""
  ) {
    return null;
  }


  const unidadId =
    Number(valor);


  if (
    !Number.isInteger(unidadId) ||
    unidadId <= 0
  ) {
    return null;
  }


  return unidadId;
};


// =========================================================
// RESPONDER ERRORES DEL SERVICIO
// =========================================================

const responderErrorServicio = (
  res,
  error
) => {
  switch (error) {
    case "UNIDAD_NO_ENCONTRADA":
      return res.status(404).json({
        mensaje:
          "Unidad no encontrada",
      });


    case "UNIDAD_SIN_UBICACION":
      return res.status(409).json({
        mensaje:
          "La unidad todavía no tiene una ubicación GPS",
      });


    case "UBICACION_UNIDAD_INVALIDA":
      return res.status(500).json({
        mensaje:
          "La ubicación GPS de la unidad no es válida",
      });


    case "RUTA_SIN_PARADAS":
      return res.status(404).json({
        mensaje:
          "La ruta de la unidad no tiene paradas registradas",
      });


    case "PARADAS_SIN_COORDENADAS":
      return res.status(500).json({
        mensaje:
          "Las paradas de la ruta no tienen coordenadas válidas",
      });


    case "SIGUIENTE_PARADA_SIN_COORDENADAS":
      return res.status(500).json({
        mensaje:
          "La siguiente parada no tiene coordenadas válidas",
      });


    case "ESTADO_RECORRIDO_INVALIDO":
      return res.status(409).json({
        mensaje:
          "La última parada registrada no pertenece a la ruta de la unidad",
      });


    default:
      return res.status(500).json({
        mensaje:
          "Error interno procesando la unidad",
      });
  }
};


// =========================================================
// OBTENER TODAS LAS UNIDADES
// GET /API/UNIDADES
// =========================================================

const obtenerTodasLasUnidades = async (
  req,
  res
) => {
  try {
    const unidades =
      await unidadesServicio
        .obtenerUnidades();


    return res.status(200).json(
      unidades
    );

  } catch (error) {
    console.error(
      "Error obteniendo unidades:",
      error
    );


    return res.status(500).json({
      mensaje:
        "Error obteniendo unidades",
    });
  }
};


// =========================================================
// OBTENER SIGUIENTE PARADA
// GET /API/UNIDADES/:ID/SIGUIENTE-PARADA
// =========================================================

const obtenerSiguienteParada = async (
  req,
  res
) => {
  try {
    const unidadId =
      obtenerUnidadId(
        req.params.id
      );


    if (
      unidadId === null
    ) {
      return res.status(400).json({
        mensaje:
          "ID de unidad no válido",
      });
    }


    const resultado =
      await unidadesServicio
        .obtenerSiguienteParada(
          unidadId
        );


    if (
      resultado.error
    ) {
      return responderErrorServicio(
        res,
        resultado.error
      );
    }


    return res.status(200).json(
      resultado
    );

  } catch (error) {
    console.error(
      "Error obteniendo siguiente parada:",
      error
    );


    return res.status(500).json({
      mensaje:
        "Error obteniendo la siguiente parada",
    });
  }
};


// =========================================================
// OBTENER ESTIMACIÓN DE LLEGADA
// GET /API/UNIDADES/:ID/ESTIMACION
// =========================================================

const obtenerEstimacionUnidad = async (
  req,
  res
) => {
  try {
    const unidadId =
      obtenerUnidadId(
        req.params.id
      );


    if (
      unidadId === null
    ) {
      return res.status(400).json({
        mensaje:
          "ID de unidad no válido",
      });
    }


    const resultado =
      await unidadesServicio
        .obtenerEstimacionUnidad(
          unidadId
        );


    if (
      resultado.error
    ) {
      return responderErrorServicio(
        res,
        resultado.error
      );
    }


    return res.status(200).json(
      resultado
    );

  } catch (error) {
    console.error(
      "Error calculando estimación de llegada:",
      error
    );


    return res.status(500).json({
      mensaje:
        "Error calculando el tiempo estimado de llegada",
    });
  }
};


// =========================================================
// EXPORTACIONES
// =========================================================

module.exports = {
  obtenerTodasLasUnidades,
  obtenerSiguienteParada,
  obtenerEstimacionUnidad,
};