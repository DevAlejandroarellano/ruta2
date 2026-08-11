const pool = require("../basedatos/conexion");

const { ErrorApp } = require("../utilidades/errores");

const eventos = require("../tiemporeal/eventos");


// =========================================================
// AYUDA: UNIDAD ASIGNADA AL CHOFER (con ruta)
// =========================================================

const obtenerUnidadDelChofer = async (
    ejecutor,
    choferUid
) => {

    const resultado = await ejecutor.query(
        `
        SELECT
            u.id            AS unidad_id,
            u.nombre        AS unidad_nombre,
            r.id            AS ruta_id,
            r.nombre        AS ruta_nombre,
            r.color         AS ruta_color

        FROM unidades u
        INNER JOIN rutas r ON r.id = u.ruta_id

        WHERE u.chofer_uid = $1
        LIMIT 1
        `,
        [choferUid]
    );

    if (resultado.rows.length === 0) {
        throw new ErrorApp(
            "No tienes ninguna unidad asignada",
            404,
            "SIN_UNIDAD_ASIGNADA"
        );
    }

    return resultado.rows[0];

};


// =========================================================
// FORMATEAR JORNADA
// =========================================================

const formatearJornada = (fila) => ({
    jornadaId: fila.id,
    choferUid: fila.chofer_uid,
    unidadId: fila.unidad_id,
    inicio: fila.inicio,
    fin: fila.fin,
    estado: fila.estado,
});


// =========================================================
// INICIAR JORNADA
//
// Reglas (respaldadas por indices unicos parciales en BD):
//   - un chofer no puede tener dos jornadas activas
//   - una unidad no puede tener dos jornadas activas
// =========================================================

const iniciarJornada = async (choferUid) => {

    const cliente = await pool.connect();

    try {

        await cliente.query("BEGIN");

        const unidad = await obtenerUnidadDelChofer(
            cliente,
            choferUid
        );

        let nuevaJornada;

        try {

            nuevaJornada = await cliente.query(
                `
                INSERT INTO jornadas (chofer_uid, unidad_id)
                VALUES ($1, $2)
                RETURNING id, chofer_uid, unidad_id, inicio, fin, estado
                `,
                [choferUid, unidad.unidad_id]
            );

        } catch (error) {

            // 23505 = violacion de indice unico parcial
            if (error.code === "23505") {

                if (
                    error.constraint === "uq_jornadas_chofer_activa"
                ) {
                    throw new ErrorApp(
                        "Ya tienes una jornada activa",
                        409,
                        "JORNADA_YA_ACTIVA"
                    );
                }

                throw new ErrorApp(
                    "La unidad ya tiene una jornada activa de otro chofer",
                    409,
                    "UNIDAD_OCUPADA"
                );

            }

            throw error;

        }

        // La unidad entra en servicio al iniciar la jornada.
        await cliente.query(
            `
            UPDATE unidades
            SET estado = 'en_servicio'
            WHERE id = $1
            `,
            [unidad.unidad_id]
        );

        await cliente.query("COMMIT");

        return {
            jornada: formatearJornada(nuevaJornada.rows[0]),
            unidad: {
                unidadId: unidad.unidad_id,
                nombreUnidad: unidad.unidad_nombre,
                rutaId: unidad.ruta_id,
                ruta: unidad.ruta_nombre,
                colorRuta: unidad.ruta_color,
            },
        };

    } catch (error) {

        await cliente.query("ROLLBACK").catch(() => {});
        throw error;

    } finally {

        cliente.release();

    }

};


// =========================================================
// OBTENER JORNADA ACTIVA (o null)
// =========================================================

const obtenerJornadaActiva = async (choferUid) => {

    const resultado = await pool.query(
        `
        SELECT id, chofer_uid, unidad_id, inicio, fin, estado
        FROM jornadas
        WHERE chofer_uid = $1
          AND estado = 'activa'
        LIMIT 1
        `,
        [choferUid]
    );

    if (resultado.rows.length === 0) {
        return null;
    }

    return formatearJornada(resultado.rows[0]);

};


// =========================================================
// FINALIZAR JORNADA
//
// Reglas:
//   - la jornada debe existir, pertenecer al chofer y estar activa
//   - una jornada finalizada no puede volver a activarse
//   - viaje abierto:
//       esperando_salida -> se cancela automaticamente
//       en_destino       -> se finaliza automaticamente
//       en_ruta          -> 409 (hay un viaje en curso)
//   - la unidad queda fuera de servicio y se limpian
//     espera e incidente
// =========================================================

const finalizarJornada = async (
    choferUid,
    jornadaId
) => {

    const id = Number(jornadaId);

    if (!Number.isInteger(id) || id <= 0) {
        throw new ErrorApp(
            "El id de la jornada no es valido",
            400,
            "JORNADA_ID_INVALIDO"
        );
    }

    const cliente = await pool.connect();

    try {

        await cliente.query("BEGIN");

        const jornadaResultado = await cliente.query(
            `
            SELECT id, chofer_uid, unidad_id, inicio, fin, estado
            FROM jornadas
            WHERE id = $1
            FOR UPDATE
            `,
            [id]
        );

        if (jornadaResultado.rows.length === 0) {
            throw new ErrorApp(
                "La jornada no existe",
                404,
                "JORNADA_NO_ENCONTRADA"
            );
        }

        const jornada = jornadaResultado.rows[0];

        if (jornada.chofer_uid !== choferUid) {
            throw new ErrorApp(
                "Esta jornada no te pertenece",
                403,
                "JORNADA_AJENA"
            );
        }

        if (jornada.estado !== "activa") {
            throw new ErrorApp(
                "La jornada ya fue finalizada",
                409,
                "JORNADA_YA_FINALIZADA"
            );
        }

        // Ruta de la unidad (para las rooms de tiempo real)
        const unidadFila = await cliente.query(
            `
            SELECT ruta_id
            FROM unidades
            WHERE id = $1
            `,
            [jornada.unidad_id]
        );

        const rutaId = unidadFila.rows[0]?.ruta_id ?? null;

        // Viaje abierto de esta jornada
        const recorridoAbierto = await cliente.query(
            `
            SELECT id, estado
            FROM recorridos
            WHERE unidad_id = $1
              AND estado IN ('esperando_salida', 'en_ruta', 'en_destino')
            LIMIT 1
            FOR UPDATE
            `,
            [jornada.unidad_id]
        );

        let recorridoCerrado = null;

        if (recorridoAbierto.rows.length > 0) {

            const recorrido = recorridoAbierto.rows[0];

            if (recorrido.estado === "en_ruta") {
                throw new ErrorApp(
                    "Tienes un viaje en curso. Finalizalo antes de terminar la jornada",
                    409,
                    "VIAJE_EN_CURSO"
                );
            }

            const estadoFinal =
                recorrido.estado === "esperando_salida"
                    ? "cancelado"
                    : "finalizado";

            await cliente.query(
                `
                UPDATE recorridos
                SET estado = $2,
                    fecha_fin = NOW()
                WHERE id = $1
                `,
                [recorrido.id, estadoFinal]
            );

            recorridoCerrado = {
                recorridoId: recorrido.id,
                estado: estadoFinal,
            };

        }

        const jornadaFinalizada = await cliente.query(
            `
            UPDATE jornadas
            SET estado = 'finalizada',
                fin = NOW()
            WHERE id = $1
            RETURNING id, chofer_uid, unidad_id, inicio, fin, estado
            `,
            [id]
        );

        // La unidad sale de servicio y se limpia su estado operativo.
        await cliente.query(
            `
            UPDATE unidades
            SET estado = 'fuera_servicio',
                espera_parada_id = NULL,
                espera_sale_en = NULL,
                incidente_tipo = NULL,
                incidente_mensaje = NULL,
                incidente_en = NULL
            WHERE id = $1
            `,
            [jornada.unidad_id]
        );

        await cliente.query("COMMIT");

        // Emisiones SOLO despues del COMMIT
        const destinoEventos = {
            rutaId,
            unidadId: jornada.unidad_id,
            choferUid,
        };

        if (recorridoCerrado) {

            if (recorridoCerrado.estado === "cancelado") {
                // El emisor ya envuelve en { recorrido }: pasar el
                // objeto plano (hallazgo I2: iba doblemente anidado).
                eventos.emitirSalidaCancelada(
                    destinoEventos,
                    recorridoCerrado
                );
            } else {
                eventos.emitirViajeFinalizado(
                    destinoEventos,
                    recorridoCerrado
                );
            }

        }

        eventos.emitirJornadaFinalizada(destinoEventos, {
            jornadaId: jornadaFinalizada.rows[0].id,
        });

        return {
            jornada: formatearJornada(jornadaFinalizada.rows[0]),
        };

    } catch (error) {

        await cliente.query("ROLLBACK").catch(() => {});
        throw error;

    } finally {

        cliente.release();

    }

};


module.exports = {
    obtenerUnidadDelChofer,
    iniciarJornada,
    obtenerJornadaActiva,
    finalizarJornada,
};
