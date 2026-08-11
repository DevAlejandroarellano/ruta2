const gpsServicio = require(
  "../servicios/gps.servicio"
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
// VALIDAR COORDENADA
// =========================================================

const obtenerCoordenada = (
  valor,
  minimo,
  maximo
) => {
  if (
    valor === null ||
    valor === undefined ||
    valor === ""
  ) {
    return null;
  }

  const coordenada =
    Number(valor);

  if (
    !Number.isFinite(coordenada) ||
    coordenada < minimo ||
    coordenada > maximo
  ) {
    return null;
  }

  return coordenada;
};


// =========================================================
// VALIDAR PRECISION GPS
// =========================================================

const obtenerPrecision = (
  valor
) => {
  if (
    valor === null ||
    valor === undefined ||
    valor === ""
  ) {
    return null;
  }

  const precision =
    Number(valor);

  if (
    !Number.isFinite(precision) ||
    precision < 0
  ) {
    return null;
  }

  return precision;
};


// =========================================================
// RESPONDER ERRORES DEL SERVICIO
// =========================================================

const responderErrorServicio = (
  res,
  error
) => {
  switch (error) {
    case "DATOS_GPS_INVALIDOS":
      return res.status(400).json({
        mensaje:
          "Los datos GPS enviados no son validos",
      });

    case "UNIDAD_NO_ENCONTRADA":
      return res.status(404).json({
        mensaje:
          "Unidad no encontrada",
      });

    case "RUTA_SIN_PARADAS":
      return res.status(404).json({
        mensaje:
          "La ruta de la unidad no tiene paradas registradas",
      });

    case "PARADAS_SIN_COORDENADAS":
      return res.status(500).json({
        mensaje:
          "Las paradas de la ruta no tienen coordenadas validas",
      });

    case "SIGUIENTE_PARADA_SIN_COORDENADAS":
      return res.status(500).json({
        mensaje:
          "La siguiente parada no tiene coordenadas validas",
      });

    case "ESTADO_RECORRIDO_INVALIDO":
      return res.status(409).json({
        mensaje:
          "La ultima parada registrada no pertenece a la ruta de la unidad",
      });

    case "RECORRIDO_NO_ACTIVO":
      return res.status(409).json({
        error:
          "No hay un viaje abierto. Programa tu salida o inicia el recorrido antes de enviar GPS",
        mensaje:
          "No hay un viaje abierto. Programa tu salida o inicia el recorrido antes de enviar GPS",
      });

    case "USUARIO_GPS_NO_IDENTIFICADO":
      return res.status(401).json({
        mensaje:
          "No se pudo identificar al usuario que envia el GPS",
      });

    case "ROL_GPS_NO_AUTORIZADO":
      return res.status(403).json({
        mensaje:
          "Tu rol no tiene permiso para actualizar GPS",
      });

    case "UNIDAD_NO_ASIGNADA_CHOFER":
      return res.status(403).json({
        mensaje:
          "No tienes asignada esta unidad",
      });

    default:
      return res.status(500).json({
        mensaje:
          "Error interno procesando la ubicacion GPS",
      });
  }
};


// =========================================================
// ACTUALIZAR UBICACION GPS REAL
// =========================================================

const actualizarUbicacion = async (
  req,
  res
) => {
  try {
    const {
      unidadId,
      latitud,
      longitud,
      precision,
      velocidad,
      rumbo,
    } = req.body;

    const id =
      obtenerUnidadId(
        unidadId
      );

    const lat =
      obtenerCoordenada(
        latitud,
        -90,
        90
      );

    const lng =
      obtenerCoordenada(
        longitud,
        -180,
        180
      );

    const precisionGps =
      obtenerPrecision(
        precision
      );

    if (
      id === null ||
      lat === null ||
      lng === null
    ) {
      return res.status(400).json({
        mensaje:
          "unidadId, latitud y longitud deben contener valores validos",
      });
    }

    const resultado =
      await gpsServicio
        .actualizarUbicacionUnidad(
          id,
          lat,
          lng,
          {
            precisionGpsMetros:
              precisionGps,

            velocidadKmh:
              velocidad,

            rumboGrados:
              rumbo,

            fuenteGps:
              "real",

            firebaseUid:
              req.usuarioFirebase.uid,

            rolUsuario:
              req.usuarioSistema.rol_usuario,
          }
        );

    if (resultado.error) {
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
      "Error actualizando ubicacion GPS:",
      error
    );

    return res.status(500).json({
      mensaje:
        "Error actualizando ubicacion",
    });
  }
};


// =========================================================
// OBTENER UBICACION DE UNIDAD PARA ESTUDIANTES
// =========================================================

const obtenerUbicacionUnidad = async (
  req,
  res
) => {
  try {
    const unidadId =
      obtenerUnidadId(
        req.params.unidadId
      );

    if (
      unidadId === null
    ) {
      return res.status(400).json({
        mensaje:
          "El id de la unidad no es valido",
      });
    }

    const resultado =
      await gpsServicio
        .obtenerUbicacionUnidad(
          unidadId
        );

    if (resultado.error) {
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
      "Error obteniendo ubicacion GPS:",
      error
    );

    return res.status(500).json({
      mensaje:
        "Error obteniendo ubicacion GPS",
    });
  }
};


// =========================================================
// EXPORTACIONES
// =========================================================

module.exports = {
  actualizarUbicacion,
  obtenerUbicacionUnidad,
};