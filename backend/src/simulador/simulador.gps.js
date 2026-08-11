const pool = require(
  "../basedatos/conexion"
);

const gpsServicio = require(
  "../servicios/gps.servicio"
);


// =========================================================
// CONFIGURACIÓN DEL SIMULADOR
// =========================================================

const INTERVALO_SIMULADOR_MS =
  5000;


// =========================================================
// OBTENER ÍNDICE INICIAL DEL SIMULADOR
// =========================================================

const obtenerIndiceInicial = (
  paradas,
  ultimaParadaId
) => {
  if (
    ultimaParadaId === null ||
    ultimaParadaId === undefined
  ) {
    return 0;
  }


  const indiceUltimaParada =
    paradas.findIndex(
      (parada) =>
        parada.id ===
        ultimaParadaId
    );


  if (
    indiceUltimaParada === -1
  ) {
    return 0;
  }


  // La ruta NO es circular: si la unidad quedo en el ultimo
  // extremo, la simulacion continua desde ahi de regreso.
  return Math.min(
    indiceUltimaParada + 1,
    paradas.length - 1
  );
};


// =========================================================
// INICIAR CICLO DE UNA UNIDAD
// =========================================================

const iniciarCicloUnidad = (
  unidad,
  paradas,
  indiceInicial
) => {
  let indice =
    indiceInicial;

  // Sentido de avance: 1 = ida, -1 = regreso.
  // En los extremos se invierte (ping-pong), igual que el
  // recorrido real ida/regreso. Sin comportamiento circular.
  let sentido = 1;


  const ejecutarMovimiento =
    async () => {
      const paradaObjetivo =
        paradas[indice];


      try {
        const resultado =
          await gpsServicio
            .actualizarUbicacionUnidad(
              unidad.id,
              paradaObjetivo.latitud,
              paradaObjetivo.longitud
            );


        if (resultado.error) {
          console.error(
            `Error simulando ${unidad.nombre}:`,
            resultado.error
          );

        } else {
          const ultimaParada =
            resultado
              .seguimiento
              .ultima_parada;


          const siguienteParada =
            resultado
              .seguimiento
              .siguiente_parada;


          console.log(
            `🚍 ${unidad.nombre} movida a: ${paradaObjetivo.nombre}`
          );


          console.log(
            `   📍 Última alcanzada: ${
              ultimaParada
                ? ultimaParada.nombre
                : "Sin registrar"
            }`
          );


          console.log(
            `   ➡️ Siguiente: ${
              siguienteParada
                ? siguienteParada.nombre
                : "Sin determinar"
            }`
          );
        }

      } catch (error) {
        console.error(
          `Error moviendo ${unidad.nombre}:`,
          error
        );
      }


      if (
        indice + sentido >= paradas.length ||
        indice + sentido < 0
      ) {
        sentido = -sentido;
      }

      indice += sentido;


      setTimeout(
        ejecutarMovimiento,
        INTERVALO_SIMULADOR_MS
      );
    };


  setTimeout(
    ejecutarMovimiento,
    INTERVALO_SIMULADOR_MS
  );
};


// =========================================================
// INICIAR SIMULADOR GPS
// =========================================================

const iniciarSimuladorGPS = async () => {
  try {
    const unidadesResultado =
      await pool.query(
        `
        SELECT
          id,
          ruta_id,
          nombre,
          ultima_parada_id

        FROM unidades

        WHERE ruta_id IS NOT NULL
          AND estado = 'en_servicio'

        ORDER BY id ASC
        `
      );


    for (
      const unidad of
      unidadesResultado.rows
    ) {
      const paradasResultado =
        await pool.query(
          `
          SELECT
            id,
            ruta_id,
            nombre,
            orden,
            latitud,
            longitud

          FROM paradas

          WHERE ruta_id = $1

          ORDER BY orden ASC
          `,
          [
            unidad.ruta_id,
          ]
        );


      const paradas =
        paradasResultado.rows;


      if (
        paradas.length < 2
      ) {
        console.warn(
          `La unidad ${unidad.nombre} no puede simularse porque su ruta tiene menos de dos paradas.`
        );

        continue;
      }


      const indiceInicial =
        obtenerIndiceInicial(
          paradas,
          unidad.ultima_parada_id
        );


      console.log(
        `🛰️ Simulador GPS iniciado para ${unidad.nombre}`
      );


      console.log(
        `   ⏱️ Intervalo: ${
          INTERVALO_SIMULADOR_MS / 1000
        } segundos`
      );


      console.log(
        `   🚏 Próximo movimiento: ${
          paradas[indiceInicial].nombre
        }`
      );


      iniciarCicloUnidad(
        unidad,
        paradas,
        indiceInicial
      );
    }

  } catch (error) {
    console.error(
      "Error iniciando simulador GPS:",
      error
    );
  }
};


// =========================================================
// EXPORTACIONES
// =========================================================

module.exports = {
  iniciarSimuladorGPS,
};