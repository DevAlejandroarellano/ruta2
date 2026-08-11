const pool = require("../basedatos/conexion");

const { ErrorApp } = require("../utilidades/errores");

const {
    obtenerUnidadDelChofer,
} = require("./jornadas.servicio");

const {
    calcularDistanciaMetros,
} = require("../utilidades/calcularDistancia");

const eventos = require("../tiemporeal/eventos");


// =========================================================
// ESTADOS DEL RECORRIDO (deben coincidir con el CHECK en BD)
//
//   esperando_salida -> en_ruta -> en_destino -> finalizado
//   esperando_salida -> cancelado
// =========================================================

const ESTADOS_ABIERTOS = [
    "esperando_salida",
    "en_ruta",
    "en_destino",
];


// =========================================================
// AYUDAS INTERNAS
// =========================================================

// Paradas de una ruta en orden ascendente.
const obtenerParadasRuta = async (
    ejecutor,
    rutaId
) => {

    const resultado = await ejecutor.query(
        `
        SELECT id, nombre, orden, latitud, longitud
        FROM paradas
        WHERE ruta_id = $1
        ORDER BY orden ASC
        `,
        [rutaId]
    );

    return resultado.rows;

};


// Extremos de la ruta: primera (menor orden) y ultima (mayor orden).
// La ruta NO es circular: estos son los unicos origenes validos.
const obtenerExtremosRuta = async (
    ejecutor,
    rutaId
) => {

    const paradas = await obtenerParadasRuta(ejecutor, rutaId);

    if (paradas.length < 2) {
        throw new ErrorApp(
            "La ruta no tiene suficientes paradas para operar",
            409,
            "RUTA_SIN_PARADAS"
        );
    }

    return {
        primera: paradas[0],
        ultima: paradas[paradas.length - 1],
        paradas,
    };

};


// Recorrido abierto de una unidad (o null).
const obtenerRecorridoAbierto = async (
    ejecutor,
    unidadId,
    { bloquear = false } = {}
) => {

    const resultado = await ejecutor.query(
        `
        SELECT
            r.id,
            r.unidad_id,
            r.chofer_uid,
            r.jornada_id,
            r.estado,
            r.direccion,
            r.origen_parada_id,
            r.destino_parada_id,
            r.fecha_inicio,
            r.fecha_fin,
            r.hora_programada_salida,
            r.hora_inicio_real,
            r.hora_llegada_destino,
            po.nombre AS origen_nombre,
            pd.nombre AS destino_nombre,
            un.ruta_id AS ruta_id

        FROM recorridos r
        INNER JOIN unidades un ON un.id = r.unidad_id
        LEFT JOIN paradas po ON po.id = r.origen_parada_id
        LEFT JOIN paradas pd ON pd.id = r.destino_parada_id

        WHERE r.unidad_id = $1
          AND r.estado IN ('esperando_salida', 'en_ruta', 'en_destino')

        LIMIT 1
        ${bloquear ? "FOR UPDATE OF r" : ""}
        `,
        [unidadId]
    );

    return resultado.rows[0] || null;

};


// =========================================================
// TRANSICION OFICIAL DE SALIDA (fuente de verdad: backend)
//
// Si un recorrido esta en 'esperando_salida' y la hora
// programada ya llego (hora del SERVIDOR, no del telefono),
// pasa a 'en_ruta'. Se invoca de forma "perezosa" en cada
// lectura y en cada ping GPS: no se necesita un cron, y el
// estado oficial nunca depende del setInterval del cliente.
//
// hora_inicio_real = hora_programada_salida (el viaje empezo
// oficialmente a la hora programada, no cuando alguien
// consulto por primera vez).
// =========================================================

const resolverTransicionSalida = async (
    ejecutor,
    recorrido
) => {

    if (
        !recorrido ||
        recorrido.estado !== "esperando_salida"
    ) {
        return recorrido;
    }

    const actualizado = await ejecutor.query(
        `
        UPDATE recorridos
        SET estado = 'en_ruta',
            hora_inicio_real = hora_programada_salida
        WHERE id = $1
          AND estado = 'esperando_salida'
          AND hora_programada_salida IS NOT NULL
          AND hora_programada_salida <= NOW()
        RETURNING id
        `,
        [recorrido.id]
    );

    if (actualizado.rows.length === 0) {
        return recorrido;
    }

    // La espera visible para estudiantes (legado) tambien termina.
    await ejecutor.query(
        `
        UPDATE unidades
        SET espera_parada_id = NULL,
            espera_sale_en = NULL
        WHERE id = $1
        `,
        [recorrido.unidad_id]
    );

    return {
        ...recorrido,
        estado: "en_ruta",
        hora_inicio_real: recorrido.hora_programada_salida,

        // Marca interna: la transicion ocurrio en esta llamada.
        // Quien confirme la transaccion (COMMIT) debe emitir
        // el evento viaje:iniciado — nunca antes del COMMIT.
        _acabaDeIniciar: true,
    };

};


// Version sin transaccion previa: resuelve salidas vencidas de
// una unidad (usada por lecturas publicas de ubicacion).
const resolverSalidasVencidasUnidad = async (unidadId) => {

    const cliente = await pool.connect();

    try {

        await cliente.query("BEGIN");

        const recorrido = await obtenerRecorridoAbierto(
            cliente,
            unidadId,
            { bloquear: true }
        );

        const resuelto = await resolverTransicionSalida(
            cliente,
            recorrido
        );

        await cliente.query("COMMIT");

        // Emision SOLO despues del COMMIT
        if (resuelto?._acabaDeIniciar) {
            eventos.emitirViajeIniciado(
                {
                    rutaId: resuelto.ruta_id,
                    unidadId: resuelto.unidad_id,
                    choferUid: resuelto.chofer_uid,
                },
                formatearRecorrido(resuelto)
            );
        }

    } catch (error) {

        await cliente.query("ROLLBACK").catch(() => {});
        throw error;

    } finally {

        cliente.release();

    }

};


// =========================================================
// FORMATEAR RECORRIDO PARA RESPUESTAS
// =========================================================

const formatearRecorrido = (recorrido) => {

    if (!recorrido) {
        return null;
    }

    return {
        recorridoId: recorrido.id,
        jornadaId: recorrido.jornada_id,
        estado: recorrido.estado,
        direccion: recorrido.direccion,
        origen: recorrido.origen_parada_id
            ? {
                id: recorrido.origen_parada_id,
                nombre: recorrido.origen_nombre ?? null,
            }
            : null,
        destino: recorrido.destino_parada_id
            ? {
                id: recorrido.destino_parada_id,
                nombre: recorrido.destino_nombre ?? null,
            }
            : null,
        horaProgramadaSalida: recorrido.hora_programada_salida,
        horaInicioReal: recorrido.hora_inicio_real,
        horaLlegadaDestino: recorrido.hora_llegada_destino,
        fechaInicio: recorrido.fecha_inicio,
        fechaFin: recorrido.fecha_fin,
    };

};


// =========================================================
// OBTENER UNIDAD ASIGNADA AL CHOFER (respuesta para la app)
// =========================================================

const obtenerUnidadAsignada = async (choferUid) => {

    const unidad = await obtenerUnidadDelChofer(pool, choferUid);

    return {
        unidadId: unidad.unidad_id,
        nombreUnidad: unidad.unidad_nombre,
        rutaId: unidad.ruta_id,
        ruta: unidad.ruta_nombre,
        colorRuta: unidad.ruta_color,
    };

};


// =========================================================
// RECORRIDO ACTUAL DEL CHOFER (con transicion resuelta)
// =========================================================

const obtenerRecorridoActual = async (choferUid) => {

    const cliente = await pool.connect();

    try {

        await cliente.query("BEGIN");

        const unidad = await obtenerUnidadDelChofer(
            cliente,
            choferUid
        );

        let recorrido = await obtenerRecorridoAbierto(
            cliente,
            unidad.unidad_id,
            { bloquear: true }
        );

        recorrido = await resolverTransicionSalida(
            cliente,
            recorrido
        );

        await cliente.query("COMMIT");

        // Emision SOLO despues del COMMIT
        if (recorrido?._acabaDeIniciar) {
            eventos.emitirViajeIniciado(
                {
                    rutaId: recorrido.ruta_id,
                    unidadId: recorrido.unidad_id,
                    choferUid: recorrido.chofer_uid,
                },
                formatearRecorrido(recorrido)
            );
        }

        return formatearRecorrido(recorrido);

    } catch (error) {

        await cliente.query("ROLLBACK").catch(() => {});
        throw error;

    } finally {

        cliente.release();

    }

};


// =========================================================
// VALIDAR MINUTOS DE SALIDA
// La UI ofrece 2/5/10/15/20/30; el backend acepta 1..120.
// =========================================================

const validarMinutos = (minutos) => {

    const min = Number(minutos);

    if (
        !Number.isInteger(min) ||
        min < 1 ||
        min > 120
    ) {
        throw new ErrorApp(
            "Los minutos deben ser un numero entero entre 1 y 120",
            400,
            "MINUTOS_INVALIDOS"
        );
    }

    return min;

};


// =========================================================
// PROGRAMAR SALIDA (crea el viaje en 'esperando_salida')
//
// - Requiere jornada activa.
// - El origen debe ser un extremo de la ruta (primera o
//   ultima parada). NO se usan IDs fijos: se consultan de BD.
// - direccion: origen = primera -> 'ida'; origen = ultima ->
//   'regreso'. destino = extremo opuesto.
// - hora_programada_salida = NOW() del SERVIDOR + minutos
//   (hora ABSOLUTA, fuente de verdad del cronometro).
// - Si el viaje anterior quedo 'en_destino', se finaliza aqui
//   y el nuevo viaje parte por defecto desde ese destino.
// =========================================================

const programarSalida = async (
    choferUid,
    minutos,
    origenParadaId = null
) => {

    const min = validarMinutos(minutos);

    const cliente = await pool.connect();

    try {

        await cliente.query("BEGIN");

        const unidad = await obtenerUnidadDelChofer(
            cliente,
            choferUid
        );

        // Jornada activa obligatoria
        const jornadaResultado = await cliente.query(
            `
            SELECT id
            FROM jornadas
            WHERE chofer_uid = $1
              AND estado = 'activa'
            LIMIT 1
            FOR UPDATE
            `,
            [choferUid]
        );

        if (jornadaResultado.rows.length === 0) {
            throw new ErrorApp(
                "No hay una jornada activa. Inicia tu jornada primero",
                409,
                "SIN_JORNADA_ACTIVA"
            );
        }

        const jornadaId = jornadaResultado.rows[0].id;

        // Viaje abierto actual
        let abierto = await obtenerRecorridoAbierto(
            cliente,
            unidad.unidad_id,
            { bloquear: true }
        );

        abierto = await resolverTransicionSalida(
            cliente,
            abierto
        );

        let origenPorDefectoId = null;

        if (abierto) {

            if (abierto.estado === "esperando_salida") {
                throw new ErrorApp(
                    "Ya hay una salida programada. Puedes cambiarla o cancelarla",
                    409,
                    "SALIDA_YA_PROGRAMADA"
                );
            }

            if (abierto.estado === "en_ruta") {
                throw new ErrorApp(
                    "Hay un viaje en curso. Finalizalo antes de programar otra salida",
                    409,
                    "VIAJE_EN_CURSO"
                );
            }

            // en_destino: el viaje anterior termina y el nuevo
            // parte, por defecto, desde donde quedo el autobus.
            await cliente.query(
                `
                UPDATE recorridos
                SET estado = 'finalizado',
                    fecha_fin = NOW()
                WHERE id = $1
                `,
                [abierto.id]
            );

            origenPorDefectoId = abierto.destino_parada_id;

        }

        // Extremos reales de la ruta (desde BD, sin IDs fijos)
        const { primera, ultima } = await obtenerExtremosRuta(
            cliente,
            unidad.ruta_id
        );

        const origenId =
            origenParadaId !== null &&
            origenParadaId !== undefined
                ? Number(origenParadaId)
                : origenPorDefectoId;

        if (!origenId) {
            throw new ErrorApp(
                "Debes indicar el origen de la salida (origenParadaId)",
                400,
                "ORIGEN_REQUERIDO"
            );
        }

        if (
            origenId !== primera.id &&
            origenId !== ultima.id
        ) {
            throw new ErrorApp(
                "El origen debe ser uno de los extremos de la ruta",
                400,
                "ORIGEN_INVALIDO"
            );
        }

        const direccion =
            origenId === primera.id
                ? "ida"
                : "regreso";

        const destino =
            direccion === "ida"
                ? ultima
                : primera;

        const origen =
            direccion === "ida"
                ? primera
                : ultima;

        // Crear el viaje en esperando_salida con hora ABSOLUTA
        let nuevo;

        try {

            nuevo = await cliente.query(
                `
                INSERT INTO recorridos (
                    unidad_id,
                    chofer_uid,
                    jornada_id,
                    estado,
                    direccion,
                    origen_parada_id,
                    destino_parada_id,
                    fecha_inicio,
                    hora_programada_salida
                )
                VALUES (
                    $1, $2, $3,
                    'esperando_salida',
                    $4, $5, $6,
                    NOW(),
                    NOW() + ($7 * INTERVAL '1 minute')
                )
                RETURNING
                    id, unidad_id, chofer_uid, jornada_id, estado,
                    direccion, origen_parada_id, destino_parada_id,
                    fecha_inicio, fecha_fin,
                    hora_programada_salida, hora_inicio_real,
                    hora_llegada_destino
                `,
                [
                    unidad.unidad_id,
                    choferUid,
                    jornadaId,
                    direccion,
                    origen.id,
                    destino.id,
                    min,
                ]
            );

        } catch (error) {

            if (error.code === "23505") {
                throw new ErrorApp(
                    "Ya existe un viaje abierto para esta unidad",
                    409,
                    "VIAJE_ABIERTO_DUPLICADO"
                );
            }

            throw error;

        }

        // La unidad queda anclada en el origen y con la espera
        // visible para los estudiantes (compatibilidad con el
        // mecanismo legado unidades.espera_*).
        await cliente.query(
            `
            UPDATE unidades
            SET estado = 'en_servicio',
                ultima_parada_id = $2,
                espera_parada_id = $2,
                espera_sale_en = $3
            WHERE id = $1
            `,
            [
                unidad.unidad_id,
                origen.id,
                nuevo.rows[0].hora_programada_salida,
            ]
        );

        await cliente.query("COMMIT");

        const fila = nuevo.rows[0];

        const salida = {
            ...formatearRecorrido({
                ...fila,
                origen_nombre: origen.nombre,
                destino_nombre: destino.nombre,
            }),
            minutos: min,
            salidaEnSegundos: min * 60,
        };

        // Emision SOLO despues del COMMIT.
        // Nota: si aqui se finalizo el viaje anterior (en_destino),
        // este evento lo supersede: los clientes reemplazan el
        // estado completo de la unidad con el nuevo viaje.
        eventos.emitirSalidaProgramada(
            {
                rutaId: unidad.ruta_id,
                unidadId: unidad.unidad_id,
                choferUid,
            },
            salida
        );

        return salida;

    } catch (error) {

        await cliente.query("ROLLBACK").catch(() => {});
        throw error;

    } finally {

        cliente.release();

    }

};


// =========================================================
// CAMBIAR SALIDA (mismo viaje, nueva hora absoluta)
// =========================================================

const cambiarSalida = async (
    choferUid,
    minutos
) => {

    const min = validarMinutos(minutos);

    const cliente = await pool.connect();

    try {

        await cliente.query("BEGIN");

        const unidad = await obtenerUnidadDelChofer(
            cliente,
            choferUid
        );

        let abierto = await obtenerRecorridoAbierto(
            cliente,
            unidad.unidad_id,
            { bloquear: true }
        );

        abierto = await resolverTransicionSalida(
            cliente,
            abierto
        );

        if (!abierto || abierto.estado !== "esperando_salida") {

            if (abierto && abierto.estado === "en_ruta") {
                throw new ErrorApp(
                    "La salida ya ocurrio: el viaje esta en curso",
                    409,
                    "SALIDA_YA_OCURRIO"
                );
            }

            throw new ErrorApp(
                "No hay una salida programada para cambiar",
                404,
                "SIN_SALIDA_PROGRAMADA"
            );

        }

        const actualizado = await cliente.query(
            `
            UPDATE recorridos
            SET hora_programada_salida = NOW() + ($2 * INTERVAL '1 minute')
            WHERE id = $1
            RETURNING
                id, unidad_id, chofer_uid, jornada_id, estado,
                direccion, origen_parada_id, destino_parada_id,
                fecha_inicio, fecha_fin,
                hora_programada_salida, hora_inicio_real,
                hora_llegada_destino
            `,
            [abierto.id, min]
        );

        const fila = actualizado.rows[0];

        await cliente.query(
            `
            UPDATE unidades
            SET espera_sale_en = $2
            WHERE id = $1
            `,
            [unidad.unidad_id, fila.hora_programada_salida]
        );

        await cliente.query("COMMIT");

        const salida = {
            ...formatearRecorrido({
                ...fila,
                origen_nombre: abierto.origen_nombre,
                destino_nombre: abierto.destino_nombre,
            }),
            minutos: min,
            salidaEnSegundos: min * 60,
        };

        // Emision SOLO despues del COMMIT
        eventos.emitirSalidaActualizada(
            {
                rutaId: unidad.ruta_id,
                unidadId: unidad.unidad_id,
                choferUid,
            },
            salida
        );

        return salida;

    } catch (error) {

        await cliente.query("ROLLBACK").catch(() => {});
        throw error;

    } finally {

        cliente.release();

    }

};


// =========================================================
// CANCELAR SALIDA (esperando_salida -> cancelado)
//
// El viaje cancelado persiste con su estado: no puede
// "iniciarse como si nada" porque ya no es un viaje abierto.
// =========================================================

const cancelarSalidaProgramada = async (choferUid) => {

    const cliente = await pool.connect();

    try {

        await cliente.query("BEGIN");

        const unidad = await obtenerUnidadDelChofer(
            cliente,
            choferUid
        );

        let abierto = await obtenerRecorridoAbierto(
            cliente,
            unidad.unidad_id,
            { bloquear: true }
        );

        abierto = await resolverTransicionSalida(
            cliente,
            abierto
        );

        if (!abierto || abierto.estado !== "esperando_salida") {

            if (abierto && abierto.estado === "en_ruta") {
                throw new ErrorApp(
                    "La salida ya ocurrio: el viaje esta en curso",
                    409,
                    "SALIDA_YA_OCURRIO"
                );
            }

            throw new ErrorApp(
                "No hay una salida programada para cancelar",
                404,
                "SIN_SALIDA_PROGRAMADA"
            );

        }

        const cancelado = await cliente.query(
            `
            UPDATE recorridos
            SET estado = 'cancelado',
                fecha_fin = NOW()
            WHERE id = $1
            RETURNING
                id, unidad_id, chofer_uid, jornada_id, estado,
                direccion, origen_parada_id, destino_parada_id,
                fecha_inicio, fecha_fin,
                hora_programada_salida, hora_inicio_real,
                hora_llegada_destino
            `,
            [abierto.id]
        );

        await cliente.query(
            `
            UPDATE unidades
            SET espera_parada_id = NULL,
                espera_sale_en = NULL
            WHERE id = $1
            `,
            [unidad.unidad_id]
        );

        await cliente.query("COMMIT");

        const salida = {
            ...formatearRecorrido({
                ...cancelado.rows[0],
                origen_nombre: abierto.origen_nombre,
                destino_nombre: abierto.destino_nombre,
            }),
        };

        // Emision SOLO despues del COMMIT: los estudiantes
        // reciben "SALIDA CANCELADA" sin esperar al polling.
        eventos.emitirSalidaCancelada(
            {
                rutaId: unidad.ruta_id,
                unidadId: unidad.unidad_id,
                choferUid,
            },
            salida
        );

        return salida;

    } catch (error) {

        await cliente.query("ROLLBACK").catch(() => {});
        throw error;

    } finally {

        cliente.release();

    }

};


// =========================================================
// INICIAR VIAJE AHORA (esperando_salida -> en_ruta)
//
// El chofer puede salir antes de la hora programada (el es
// la autoridad fisica en la parada). El backend registra la
// hora real de inicio.
// =========================================================

const iniciarViaje = async (choferUid) => {

    const cliente = await pool.connect();

    try {

        await cliente.query("BEGIN");

        const unidad = await obtenerUnidadDelChofer(
            cliente,
            choferUid
        );

        let abierto = await obtenerRecorridoAbierto(
            cliente,
            unidad.unidad_id,
            { bloquear: true }
        );

        abierto = await resolverTransicionSalida(
            cliente,
            abierto
        );

        if (!abierto) {
            throw new ErrorApp(
                "No hay una salida programada. Programa tu salida primero",
                404,
                "SIN_SALIDA_PROGRAMADA"
            );
        }

        if (abierto.estado === "en_ruta") {
            // Ya transiciono (por hora o por doble toque): idempotente.
            await cliente.query("COMMIT");

            // Si la transicion ocurrio en ESTA llamada (por hora
            // vencida), emitir despues del COMMIT.
            if (abierto._acabaDeIniciar) {
                eventos.emitirViajeIniciado(
                    {
                        rutaId: unidad.ruta_id,
                        unidadId: unidad.unidad_id,
                        choferUid,
                    },
                    formatearRecorrido(abierto)
                );
            }

            return {
                ...formatearRecorrido(abierto),
                yaEstabaEnRuta: true,
            };
        }

        if (abierto.estado !== "esperando_salida") {
            throw new ErrorApp(
                "El viaje ya llego a su destino",
                409,
                "VIAJE_EN_DESTINO"
            );
        }

        const actualizado = await cliente.query(
            `
            UPDATE recorridos
            SET estado = 'en_ruta',
                hora_inicio_real = NOW()
            WHERE id = $1
            RETURNING
                id, unidad_id, chofer_uid, jornada_id, estado,
                direccion, origen_parada_id, destino_parada_id,
                fecha_inicio, fecha_fin,
                hora_programada_salida, hora_inicio_real,
                hora_llegada_destino
            `,
            [abierto.id]
        );

        await cliente.query(
            `
            UPDATE unidades
            SET espera_parada_id = NULL,
                espera_sale_en = NULL,
                ultima_parada_id = $2
            WHERE id = $1
            `,
            [unidad.unidad_id, abierto.origen_parada_id]
        );

        await cliente.query("COMMIT");

        const recorridoIniciado = {
            ...formatearRecorrido({
                ...actualizado.rows[0],
                origen_nombre: abierto.origen_nombre,
                destino_nombre: abierto.destino_nombre,
            }),
        };

        // Emision SOLO despues del COMMIT
        eventos.emitirViajeIniciado(
            {
                rutaId: unidad.ruta_id,
                unidadId: unidad.unidad_id,
                choferUid,
            },
            recorridoIniciado
        );

        return recorridoIniciado;

    } catch (error) {

        await cliente.query("ROLLBACK").catch(() => {});
        throw error;

    } finally {

        cliente.release();

    }

};


// =========================================================
// FINALIZAR RECORRIDO ACTUAL (en_ruta | en_destino -> finalizado)
//
// La jornada sigue activa y la unidad sigue en servicio:
// el chofer normalmente programara el regreso.
// =========================================================

const finalizarRecorridoActual = async (choferUid) => {

    const cliente = await pool.connect();

    try {

        await cliente.query("BEGIN");

        const unidad = await obtenerUnidadDelChofer(
            cliente,
            choferUid
        );

        let abierto = await obtenerRecorridoAbierto(
            cliente,
            unidad.unidad_id,
            { bloquear: true }
        );

        abierto = await resolverTransicionSalida(
            cliente,
            abierto
        );

        if (!abierto) {
            throw new ErrorApp(
                "No hay un viaje abierto para finalizar",
                404,
                "SIN_VIAJE_ABIERTO"
            );
        }

        if (abierto.estado === "esperando_salida") {
            throw new ErrorApp(
                "El viaje aun no comienza. Cancela la salida en su lugar",
                409,
                "VIAJE_NO_INICIADO"
            );
        }

        const finalizado = await cliente.query(
            `
            UPDATE recorridos
            SET estado = 'finalizado',
                fecha_fin = NOW()
            WHERE id = $1
            RETURNING
                id, unidad_id, chofer_uid, jornada_id, estado,
                direccion, origen_parada_id, destino_parada_id,
                fecha_inicio, fecha_fin,
                hora_programada_salida, hora_inicio_real,
                hora_llegada_destino
            `,
            [abierto.id]
        );

        await cliente.query("COMMIT");

        const recorridoFinalizado = {
            ...formatearRecorrido({
                ...finalizado.rows[0],
                origen_nombre: abierto.origen_nombre,
                destino_nombre: abierto.destino_nombre,
            }),
        };

        // Emision SOLO despues del COMMIT
        eventos.emitirViajeFinalizado(
            {
                rutaId: unidad.ruta_id,
                unidadId: unidad.unidad_id,
                choferUid,
            },
            recorridoFinalizado
        );

        return recorridoFinalizado;

    } catch (error) {

        await cliente.query("ROLLBACK").catch(() => {});
        throw error;

    } finally {

        cliente.release();

    }

};


// =========================================================
// LEGADO: INICIAR RECORRIDO (POST /api/chofer/iniciar)
//
// Lo usa la app movil actual (anterior al modelo de jornadas).
// Se mapea al modelo nuevo para que siga funcionando durante
// la transicion (se eliminara en la Fase 4):
//   - reutiliza la jornada activa o crea una automaticamente
//   - crea el viaje directamente 'en_ruta' (semantica vieja:
//     "ya estoy saliendo")
//   - origen: el extremo real MAS CERCANO a la posicion actual
//     de la unidad (dato real, no inventado); si no hay
//     posicion, el primer extremo de la ruta
// =========================================================

const iniciarRecorrido = async (choferUid) => {

    const cliente = await pool.connect();

    try {

        await cliente.query("BEGIN");

        const unidad = await obtenerUnidadDelChofer(
            cliente,
            choferUid
        );

        // Jornada: reutilizar activa o crear una
        let jornadaId;

        const jornadaActiva = await cliente.query(
            `
            SELECT id
            FROM jornadas
            WHERE chofer_uid = $1
              AND estado = 'activa'
            LIMIT 1
            FOR UPDATE
            `,
            [choferUid]
        );

        if (jornadaActiva.rows.length > 0) {

            jornadaId = jornadaActiva.rows[0].id;

        } else {

            try {

                const nuevaJornada = await cliente.query(
                    `
                    INSERT INTO jornadas (chofer_uid, unidad_id)
                    VALUES ($1, $2)
                    RETURNING id
                    `,
                    [choferUid, unidad.unidad_id]
                );

                jornadaId = nuevaJornada.rows[0].id;

            } catch (error) {

                if (error.code === "23505") {
                    throw new ErrorApp(
                        "La unidad ya tiene una jornada activa de otro chofer",
                        409,
                        "UNIDAD_OCUPADA"
                    );
                }

                throw error;

            }

        }

        // Sin viajes dobles
        const abierto = await obtenerRecorridoAbierto(
            cliente,
            unidad.unidad_id,
            { bloquear: true }
        );

        if (abierto) {
            throw new ErrorApp(
                "Ya existe un recorrido activo",
                409,
                "VIAJE_ABIERTO"
            );
        }

        // Extremos y origen mas cercano a la posicion real
        const { primera, ultima } = await obtenerExtremosRuta(
            cliente,
            unidad.ruta_id
        );

        const posicion = await cliente.query(
            `
            SELECT latitud, longitud
            FROM unidades
            WHERE id = $1
            `,
            [unidad.unidad_id]
        );

        const lat = Number(posicion.rows[0]?.latitud);
        const lng = Number(posicion.rows[0]?.longitud);

        let origen = primera;

        if (
            Number.isFinite(lat) &&
            Number.isFinite(lng)
        ) {

            const distanciaPrimera = calcularDistanciaMetros(
                lat, lng,
                Number(primera.latitud),
                Number(primera.longitud)
            );

            const distanciaUltima = calcularDistanciaMetros(
                lat, lng,
                Number(ultima.latitud),
                Number(ultima.longitud)
            );

            origen =
                distanciaUltima < distanciaPrimera
                    ? ultima
                    : primera;

        }

        const direccion =
            origen.id === primera.id
                ? "ida"
                : "regreso";

        const destino =
            direccion === "ida"
                ? ultima
                : primera;

        const nuevoRecorrido = await cliente.query(
            `
            INSERT INTO recorridos (
                unidad_id,
                chofer_uid,
                jornada_id,
                estado,
                direccion,
                origen_parada_id,
                destino_parada_id,
                fecha_inicio,
                hora_inicio_real
            )
            VALUES (
                $1, $2, $3,
                'en_ruta',
                $4, $5, $6,
                NOW(),
                NOW()
            )
            RETURNING id, fecha_inicio, estado
            `,
            [
                unidad.unidad_id,
                choferUid,
                jornadaId,
                direccion,
                origen.id,
                destino.id,
            ]
        );

        // El anclaje de progreso se reinicia: el GPS adoptara
        // la parada real mas cercana (radio de 30 m).
        await cliente.query(
            `
            UPDATE unidades
            SET estado = 'en_servicio',
                ultima_parada_id = NULL
            WHERE id = $1
            `,
            [unidad.unidad_id]
        );

        await cliente.query("COMMIT");

        // Emision SOLO despues del COMMIT
        eventos.emitirViajeIniciado(
            {
                rutaId: unidad.ruta_id,
                unidadId: unidad.unidad_id,
                choferUid,
            },
            {
                recorridoId: nuevoRecorrido.rows[0].id,
                estado: "en_ruta",
                direccion,
                origen: { id: origen.id, nombre: origen.nombre },
                destino: { id: destino.id, nombre: destino.nombre },
                horaInicioReal: nuevoRecorrido.rows[0].fecha_inicio,
            }
        );

        return {
            recorridoId: nuevoRecorrido.rows[0].id,
            fechaInicio: nuevoRecorrido.rows[0].fecha_inicio,
            estado: nuevoRecorrido.rows[0].estado,
            direccion,
        };

    } catch (error) {

        await cliente.query("ROLLBACK").catch(() => {});
        throw error;

    } finally {

        cliente.release();

    }

};


// =========================================================
// LEGADO: FINALIZAR RECORRIDO (POST /api/chofer/finalizar)
//
// Semantica vieja: "termine de trabajar". Cierra el viaje
// abierto, finaliza la jornada y saca la unidad de servicio.
// =========================================================

const finalizarRecorrido = async (choferUid) => {

    const cliente = await pool.connect();

    try {

        await cliente.query("BEGIN");

        const unidad = await obtenerUnidadDelChofer(
            cliente,
            choferUid
        );

        const abierto = await obtenerRecorridoAbierto(
            cliente,
            unidad.unidad_id,
            { bloquear: true }
        );

        if (!abierto || abierto.chofer_uid !== choferUid) {
            throw new ErrorApp(
                "No existe un recorrido activo para finalizar",
                404,
                "SIN_VIAJE_ABIERTO"
            );
        }

        const estadoFinal =
            abierto.estado === "esperando_salida"
                ? "cancelado"
                : "finalizado";

        const finalizado = await cliente.query(
            `
            UPDATE recorridos
            SET estado = $2,
                fecha_fin = NOW()
            WHERE id = $1
            RETURNING id, fecha_inicio, fecha_fin, estado
            `,
            [abierto.id, estadoFinal]
        );

        // Cerrar tambien la jornada (semantica legada)
        const jornadaCerrada = await cliente.query(
            `
            UPDATE jornadas
            SET estado = 'finalizada',
                fin = NOW()
            WHERE chofer_uid = $1
              AND estado = 'activa'
            RETURNING id
            `,
            [choferUid]
        );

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
            [unidad.unidad_id]
        );

        await cliente.query("COMMIT");

        // Emision SOLO despues del COMMIT
        const destinoEventos = {
            rutaId: unidad.ruta_id,
            unidadId: unidad.unidad_id,
            choferUid,
        };

        eventos.emitirViajeFinalizado(destinoEventos, {
            recorridoId: finalizado.rows[0].id,
            estado: finalizado.rows[0].estado,
            fechaFin: finalizado.rows[0].fecha_fin,
        });

        if (jornadaCerrada.rows.length > 0) {
            eventos.emitirJornadaFinalizada(destinoEventos, {
                jornadaId: jornadaCerrada.rows[0].id,
            });
        }

        return {
            recorridoId: finalizado.rows[0].id,
            fechaInicio: finalizado.rows[0].fecha_inicio,
            fechaFin: finalizado.rows[0].fecha_fin,
            estado: finalizado.rows[0].estado,
        };

    } catch (error) {

        await cliente.query("ROLLBACK").catch(() => {});
        throw error;

    } finally {

        cliente.release();

    }

};


// =========================================================
// LEGADO: ESPERA EN PARADA (unidades.espera_*)
//
// Temporizador de espera en la ultima parada alcanzada
// (lo usa la app actual a mitad de ruta). El modelo nuevo
// usa la salida programada del viaje; estas columnas se
// retiraran cuando la Fase 4 este desplegada.
// =========================================================

const programarEspera = async (
    choferUid,
    minutos
) => {

    const min = validarMinutos(minutos);

    const unidad = await pool.query(
        `
        SELECT id, ultima_parada_id
        FROM unidades
        WHERE chofer_uid = $1
        LIMIT 1
        `,
        [choferUid]
    );

    if (unidad.rows.length === 0) {
        throw new ErrorApp(
            "No tienes ninguna unidad asignada",
            404,
            "SIN_UNIDAD_ASIGNADA"
        );
    }

    const unidadId = unidad.rows[0].id;
    const ultimaParadaId = unidad.rows[0].ultima_parada_id;

    if (!ultimaParadaId) {
        throw new ErrorApp(
            "Aun no has llegado a ninguna parada para programar la salida",
            409,
            "SIN_PARADA_ACTUAL"
        );
    }

    const resultado = await pool.query(
        `
        UPDATE unidades
        SET espera_parada_id = ultima_parada_id,
            espera_sale_en = NOW() + ($2 * INTERVAL '1 minute')
        WHERE id = $1
        RETURNING espera_parada_id, espera_sale_en
        `,
        [unidadId, min]
    );

    const fila = resultado.rows[0];

    const parada = await pool.query(
        `
        SELECT nombre
        FROM paradas
        WHERE id = $1
        `,
        [fila.espera_parada_id]
    );

    return {
        paradaId: fila.espera_parada_id,
        paradaNombre: parada.rows[0]?.nombre ?? null,
        saleEn: fila.espera_sale_en,
        minutos: min,
    };

};


const cancelarEspera = async (choferUid) => {

    const resultado = await pool.query(
        `
        UPDATE unidades
        SET espera_parada_id = NULL,
            espera_sale_en = NULL
        WHERE chofer_uid = $1
        RETURNING id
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

    return { ok: true };

};


// =========================================================
// HISTORIAL DE RECORRIDOS DEL CHOFER
// =========================================================

const obtenerHistorial = async (choferUid) => {

    const resultado = await pool.query(
        `
        SELECT
            r.id,
            r.fecha_inicio,
            r.fecha_fin,
            r.estado,
            r.direccion,
            r.hora_inicio_real,
            r.hora_llegada_destino,
            po.nombre AS origen_nombre,
            pd.nombre AS destino_nombre,
            ru.nombre AS ruta_nombre,
            ru.color AS ruta_color,
            u.nombre AS unidad_nombre,
            EXTRACT(
                EPOCH FROM (r.fecha_fin - COALESCE(r.hora_inicio_real, r.fecha_inicio))
            )::INTEGER AS duracion_segundos

        FROM recorridos r

        INNER JOIN unidades u ON u.id = r.unidad_id
        INNER JOIN rutas ru ON ru.id = u.ruta_id
        LEFT JOIN paradas po ON po.id = r.origen_parada_id
        LEFT JOIN paradas pd ON pd.id = r.destino_parada_id

        WHERE r.chofer_uid = $1
          AND r.estado = 'finalizado'

        ORDER BY r.fecha_inicio DESC

        LIMIT 50
        `,
        [choferUid]
    );

    return resultado.rows.map((f) => ({
        recorridoId: f.id,
        fechaInicio: f.fecha_inicio,
        fechaFin: f.fecha_fin,
        estado: f.estado,
        direccion: f.direccion,
        origenNombre: f.origen_nombre,
        destinoNombre: f.destino_nombre,
        rutaNombre: f.ruta_nombre,
        rutaColor: f.ruta_color,
        unidadNombre: f.unidad_nombre,
        duracionSegundos: f.duracion_segundos,
    }));

};


// =========================================================
// INCIDENTES
// =========================================================

const TIPOS_INCIDENTE = [
    "averia",
    "trafico",
    "bloqueo",
    "otro",
];


const reportarIncidente = async (
    choferUid,
    tipo,
    mensaje
) => {

    if (!TIPOS_INCIDENTE.includes(tipo)) {
        throw new ErrorApp(
            "Tipo de incidente no valido",
            400,
            "INCIDENTE_TIPO_INVALIDO"
        );
    }

    const msg =
        (mensaje || "")
            .toString()
            .trim()
            .slice(0, 200) || null;

    const resultado = await pool.query(
        `
        UPDATE unidades
        SET incidente_tipo = $2,
            incidente_mensaje = $3,
            incidente_en = NOW()
        WHERE chofer_uid = $1
        RETURNING id
        `,
        [choferUid, tipo, msg]
    );

    if (resultado.rows.length === 0) {
        throw new ErrorApp(
            "No tienes ninguna unidad asignada",
            404,
            "SIN_UNIDAD_ASIGNADA"
        );
    }

    return { tipo, mensaje: msg };

};


const limpiarIncidente = async (choferUid) => {

    const resultado = await pool.query(
        `
        UPDATE unidades
        SET incidente_tipo = NULL,
            incidente_mensaje = NULL,
            incidente_en = NULL
        WHERE chofer_uid = $1
        RETURNING id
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

    return { ok: true };

};


module.exports = {

    ESTADOS_ABIERTOS,

    // Modelo nuevo
    obtenerUnidadAsignada,
    obtenerRecorridoActual,
    programarSalida,
    cambiarSalida,
    cancelarSalidaProgramada,
    iniciarViaje,
    finalizarRecorridoActual,

    // Transiciones (usadas tambien por gps.servicio)
    obtenerRecorridoAbierto,
    resolverTransicionSalida,
    resolverSalidasVencidasUnidad,
    formatearRecorrido,

    // Legado (app actual; se retira en Fase 4)
    iniciarRecorrido,
    finalizarRecorrido,
    programarEspera,
    cancelarEspera,

    // Comunes
    obtenerHistorial,
    reportarIncidente,
    limpiarIncidente,

};
