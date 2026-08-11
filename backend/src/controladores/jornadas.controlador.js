const jornadasServicio = require("../servicios/jornadas.servicio");

const choferServicio = require("../servicios/chofer.servicio");

const { responderError } = require("../utilidades/errores");

const { conHoraServidor } = require("../utilidades/tiempo");


// =========================================================
// INICIAR JORNADA
// POST /api/jornadas/iniciar
// =========================================================

const iniciarJornada = async (req, res) => {

    try {

        const resultado = await jornadasServicio.iniciarJornada(
            req.usuarioFirebase.uid
        );

        return res.status(201).json(
            conHoraServidor({
                mensaje: "Jornada iniciada",
                ...resultado,
            })
        );

    } catch (error) {

        return responderError(res, error, "iniciar jornada");

    }

};


// =========================================================
// OBTENER JORNADA ACTIVA (para rehidratar la app)
// GET /api/jornadas/activa
//
// Devuelve la jornada activa del chofer (o null) junto con
// el viaje abierto actual, resolviendo primero cualquier
// transicion pendiente (esperando_salida -> en_ruta si la
// hora programada ya llego).
// =========================================================

const obtenerJornadaActiva = async (req, res) => {

    try {

        const choferUid = req.usuarioFirebase.uid;

        const jornada =
            await jornadasServicio.obtenerJornadaActiva(choferUid);

        if (!jornada) {
            return res.json(
                conHoraServidor({
                    jornada: null,
                    recorrido: null,
                })
            );
        }

        const recorrido =
            await choferServicio.obtenerRecorridoActual(choferUid);

        return res.json(
            conHoraServidor({
                jornada,
                recorrido,
            })
        );

    } catch (error) {

        return responderError(res, error, "jornada activa");

    }

};


// =========================================================
// FINALIZAR JORNADA
// POST /api/jornadas/:id/finalizar
// =========================================================

const finalizarJornada = async (req, res) => {

    try {

        const resultado = await jornadasServicio.finalizarJornada(
            req.usuarioFirebase.uid,
            req.params.id
        );

        return res.json(
            conHoraServidor({
                mensaje: "Jornada finalizada",
                ...resultado,
            })
        );

    } catch (error) {

        return responderError(res, error, "finalizar jornada");

    }

};


module.exports = {
    iniciarJornada,
    obtenerJornadaActiva,
    finalizarJornada,
};
