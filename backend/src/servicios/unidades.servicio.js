const pool = require(
  "../basedatos/conexion"
);

const {
  calcularDistanciaMetros,
} = require(
  "../utilidades/calcularDistancia"
);

const {
  VELOCIDAD_ESTIMADA_KMH,
  calcularTiempoEstimadoMinutos,
} = require(
  "../utilidades/calcularEta"
);


// =========================================================
// VALIDAR COORDENADAS
// =========================================================

const coordenadasValidas = (
  latitud,
  longitud
) => {
  if (
    latitud === null ||
    latitud === undefined ||
    latitud === "" ||
    longitud === null ||
    longitud === undefined ||
    longitud === ""
  ) {
    return false;
  }


  const lat = Number(
    latitud
  );

  const lng = Number(
    longitud
  );


  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
};


// =========================================================
// FORMATEAR PARADA
// =========================================================

const formatearParada = (
  parada
) => {
  if (!parada) {
    return null;
  }


  return {
    id:
      parada.id,

    nombre:
      parada.nombre,

    direccion:
      parada.direccion,

    plus_code:
      parada.plus_code,

    orden:
      parada.orden,

    latitud:
      parada.latitud,

    longitud:
      parada.longitud,
  };
};


// =========================================================
// OBTENER TODAS LAS UNIDADES
// =========================================================

const obtenerUnidades = async () => {
  const resultado =
    await pool.query(
      `
      SELECT
        id,
        ruta_id,
        nombre,
        latitud,
        longitud,
        estado,
        ultima_parada_id

      FROM unidades

      ORDER BY id ASC
      `
    );


  return resultado.rows;
};


// =========================================================
// OBTENER UNIDAD CON DATOS DE SU RUTA
// =========================================================

const obtenerUnidadConRuta = async (
  unidadId
) => {
  const resultado =
    await pool.query(
      `
      SELECT
        u.id,
        u.ruta_id,
        u.nombre,
        u.latitud,
        u.longitud,
        u.estado,
        u.ultima_parada_id,

        r.nombre AS ruta_nombre,
        r.color AS ruta_color

      FROM unidades u

      INNER JOIN rutas r
        ON r.id = u.ruta_id

      WHERE u.id = $1
      `,
      [
        unidadId,
      ]
    );


  return (
    resultado.rows[0] ||
    null
  );
};


// =========================================================
// OBTENER PARADAS ORDENADAS DE UNA RUTA
// =========================================================

const obtenerParadasDeRuta = async (
  rutaId
) => {
  const resultado =
    await pool.query(
      `
      SELECT
        id,
        ruta_id,
        nombre,
        direccion,
        plus_code,
        orden,
        latitud,
        longitud

      FROM paradas

      WHERE ruta_id = $1

      ORDER BY orden ASC
      `,
      [
        rutaId,
      ]
    );


  return resultado.rows;
};


// =========================================================
// OBTENER VIAJE ABIERTO DE LA UNIDAD (o null)
// =========================================================

const obtenerViajeAbierto = async (
  unidadId
) => {
  const resultado =
    await pool.query(
      `
      SELECT
        id,
        estado,
        direccion,
        origen_parada_id,
        destino_parada_id

      FROM recorridos

      WHERE unidad_id = $1
        AND estado IN ('esperando_salida', 'en_ruta', 'en_destino')

      LIMIT 1
      `,
      [
        unidadId,
      ]
    );

  return (
    resultado.rows[0] ||
    null
  );
};


// =========================================================
// OBTENER INFORMACIÓN DEL PROGRESO DE LA UNIDAD
//
// La ruta NO es circular: el avance depende de la direccion
// del viaje abierto (ida = orden ascendente, regreso =
// descendente) y termina en la parada destino.
// Sin viaje abierto no hay "siguiente parada".
// =========================================================

const obtenerProgresoUnidad = (
  unidad,
  paradas,
  viaje
) => {

  const indiceUltimaParada =
    unidad.ultima_parada_id === null
      ? -1
      : paradas.findIndex(
        (parada) =>
          parada.id ===
          unidad.ultima_parada_id
      );

  if (
    unidad.ultima_parada_id !== null &&
    indiceUltimaParada === -1
  ) {
    return {
      error:
        "ESTADO_RECORRIDO_INVALIDO",
    };
  }

  const ultimaParada =
    indiceUltimaParada === -1
      ? null
      : paradas[indiceUltimaParada];

  if (!viaje) {
    return {
      ultimaParada,
      siguienteParada: null,
      llegoDestino: false,
      direccion: null,
    };
  }

  const direccion =
    viaje.direccion || "ida";

  const llegoDestino =
    unidad.ultima_parada_id !== null &&
    unidad.ultima_parada_id ===
      viaje.destino_parada_id;

  if (llegoDestino) {
    return {
      ultimaParada,
      siguienteParada: null,
      llegoDestino: true,
      direccion,
    };
  }

  // Sin ancla todavia: el primer objetivo es el origen del viaje.
  if (indiceUltimaParada === -1) {
    return {
      ultimaParada: null,
      siguienteParada:
        paradas.find(
          (parada) =>
            parada.id ===
            viaje.origen_parada_id
        ) || null,
      llegoDestino: false,
      direccion,
    };
  }

  const indiceSiguienteParada =
    direccion === "regreso"
      ? indiceUltimaParada - 1
      : indiceUltimaParada + 1;

  const siguienteParada =
    indiceSiguienteParada >= 0 &&
    indiceSiguienteParada < paradas.length
      ? paradas[indiceSiguienteParada]
      : null;

  return {
    ultimaParada,
    siguienteParada,
    llegoDestino: false,
    direccion,
  };
};


// =========================================================
// OBTENER SIGUIENTE PARADA
// =========================================================

const obtenerSiguienteParada = async (
  unidadId
) => {
  // =====================================================
  // 1. OBTENER UNIDAD
  // =====================================================

  const unidad =
    await obtenerUnidadConRuta(
      unidadId
    );


  if (!unidad) {
    return {
      error:
        "UNIDAD_NO_ENCONTRADA",
    };
  }


  // =====================================================
  // 2. VALIDAR GPS
  // =====================================================

  if (
    unidad.latitud === null ||
    unidad.longitud === null
  ) {
    return {
      error:
        "UNIDAD_SIN_UBICACION",
    };
  }


  if (
    !coordenadasValidas(
      unidad.latitud,
      unidad.longitud
    )
  ) {
    return {
      error:
        "UBICACION_UNIDAD_INVALIDA",
    };
  }


  // =====================================================
  // 3. OBTENER PARADAS
  // =====================================================

  const paradas =
    await obtenerParadasDeRuta(
      unidad.ruta_id
    );


  if (
    paradas.length === 0
  ) {
    return {
      error:
        "RUTA_SIN_PARADAS",
    };
  }


  // =====================================================
  // 4. OBTENER PROGRESO DE RECORRIDO (direccional)
  // =====================================================

  const viaje =
    await obtenerViajeAbierto(
      unidad.id
    );


  const progreso =
    obtenerProgresoUnidad(
      unidad,
      paradas,
      viaje
    );


  if (progreso.error) {
    return progreso;
  }


  const {
    ultimaParada,
    siguienteParada,
    llegoDestino,
    direccion,
  } = progreso;


  // =====================================================
  // 5. CALCULAR DISTANCIA (si hay siguiente parada)
  // =====================================================

  let distanciaSiguienteParadaMetros =
    null;

  if (siguienteParada) {

    if (
      !coordenadasValidas(
        siguienteParada.latitud,
        siguienteParada.longitud
      )
    ) {
      return {
        error:
          "SIGUIENTE_PARADA_SIN_COORDENADAS",
      };
    }

    distanciaSiguienteParadaMetros =
      calcularDistanciaMetros(
        unidad.latitud,
        unidad.longitud,
        siguienteParada.latitud,
        siguienteParada.longitud
      );

  }


  // =====================================================
  // 7. RESPUESTA
  // =====================================================

  return {
    unidad: {
      id:
        unidad.id,

      nombre:
        unidad.nombre,

      estado:
        unidad.estado,

      latitud:
        unidad.latitud,

      longitud:
        unidad.longitud,

      ultima_parada_id:
        unidad.ultima_parada_id,
    },

    ruta: {
      id:
        unidad.ruta_id,

      nombre:
        unidad.ruta_nombre,

      color:
        unidad.ruta_color,
    },

    ultima_parada_alcanzada:
      formatearParada(
        ultimaParada
      ),

    siguiente_parada:
      formatearParada(
        siguienteParada
      ),

    distancia_siguiente_parada_metros:
      distanciaSiguienteParadaMetros,

    direccion,

    llego_destino:
      llegoDestino,

    // Compatibilidad: la ruta ya no es circular.
    reinicia_recorrido:
      false,
  };
};


// =========================================================
// OBTENER ESTIMACIÓN DE LLEGADA
// =========================================================

const obtenerEstimacionUnidad = async (
  unidadId
) => {
  const resultadoSiguienteParada =
    await obtenerSiguienteParada(
      unidadId
    );


  if (
    resultadoSiguienteParada.error
  ) {
    return resultadoSiguienteParada;
  }


  const distanciaMetros =
    resultadoSiguienteParada
      .distancia_siguiente_parada_metros;


  // Sin siguiente parada (sin viaje abierto o llego al
  // destino) no hay estimacion que calcular.
  const tiempoEstimadoMinutos =
    distanciaMetros === null
      ? null
      : calcularTiempoEstimadoMinutos(
        distanciaMetros,
        VELOCIDAD_ESTIMADA_KMH
      );


  return {
    unidad: {
      id:
        resultadoSiguienteParada
          .unidad
          .id,

      nombre:
        resultadoSiguienteParada
          .unidad
          .nombre,

      estado:
        resultadoSiguienteParada
          .unidad
          .estado,

      ultima_parada_id:
        resultadoSiguienteParada
          .unidad
          .ultima_parada_id,
    },

    ruta: {
      id:
        resultadoSiguienteParada
          .ruta
          .id,

      nombre:
        resultadoSiguienteParada
          .ruta
          .nombre,

      color:
        resultadoSiguienteParada
          .ruta
          .color,
    },

    ultima_parada_alcanzada:
      resultadoSiguienteParada
        .ultima_parada_alcanzada,

    siguiente_parada:
      resultadoSiguienteParada
        .siguiente_parada,

    distancia_metros:
      distanciaMetros,

    velocidad_estimada_kmh:
      VELOCIDAD_ESTIMADA_KMH,

    tiempo_estimado_minutos:
      tiempoEstimadoMinutos,

    direccion:
      resultadoSiguienteParada
        .direccion,

    llego_destino:
      resultadoSiguienteParada
        .llego_destino,

    reinicia_recorrido:
      false,
  };
};


// =========================================================
// EXPORTACIONES
// =========================================================

module.exports = {
  obtenerUnidades,
  obtenerSiguienteParada,
  obtenerEstimacionUnidad,
};