const choferServicio = require("../servicios/chofer.servicio");

const { responderError } = require("../utilidades/errores");

const { conHoraServidor } = require("../utilidades/tiempo");


// =========================================================
// OBTENER UNIDAD ASIGNADA
// GET /api/chofer/unidad
// =========================================================

const obtenerUnidadAsignada = async (req, res) => {

    try {

        const unidad =
            await choferServicio.obtenerUnidadAsignada(
                req.usuarioFirebase.uid
            );

        return res.json(conHoraServidor(unidad));

    } catch (error) {

        return responderError(res, error, "unidad asignada");

    }

};


// =========================================================
// RECORRIDO ACTUAL (estado oficial, con transicion resuelta)
// GET /api/chofer/recorrido
// =========================================================

const obtenerRecorridoActual = async (req, res) => {

    try {

        const recorrido =
            await choferServicio.obtenerRecorridoActual(
                req.usuarioFirebase.uid
            );

        return res.json(
            conHoraServidor({ recorrido })
        );

    } catch (error) {

        return responderError(res, error, "recorrido actual");

    }

};


// =========================================================
// PROGRAMAR SALIDA (crea el viaje esperando_salida)
// POST /api/chofer/salida   body: { minutos, origenParadaId? }
// =========================================================

const programarSalida = async (req, res) => {

    try {

        const salida = await choferServicio.programarSalida(
            req.usuarioFirebase.uid,
            req.body.minutos,
            req.body.origenParadaId ?? null
        );

        return res.status(201).json(
            conHoraServidor({
                mensaje: "Salida programada",
                ...salida,
            })
        );

    } catch (error) {

        return responderError(res, error, "programar salida");

    }

};


// =========================================================
// CAMBIAR SALIDA
// PUT /api/chofer/salida   body: { minutos }
// =========================================================

const cambiarSalida = async (req, res) => {

    try {

        const salida = await choferServicio.cambiarSalida(
            req.usuarioFirebase.uid,
            req.body.minutos
        );

        return res.json(
            conHoraServidor({
                mensaje: "Salida actualizada",
                ...salida,
            })
        );

    } catch (error) {

        return responderError(res, error, "cambiar salida");

    }

};


// =========================================================
// CANCELAR SALIDA
// DELETE /api/chofer/salida
// =========================================================

const cancelarSalidaProgramada = async (req, res) => {

    try {

        const salida =
            await choferServicio.cancelarSalidaProgramada(
                req.usuarioFirebase.uid
            );

        return res.json(
            conHoraServidor({
                mensaje: "Salida cancelada",
                ...salida,
            })
        );

    } catch (error) {

        return responderError(res, error, "cancelar salida");

    }

};


// =========================================================
// INICIAR VIAJE AHORA
// POST /api/chofer/salir
// =========================================================

const iniciarViaje = async (req, res) => {

    try {

        const recorrido = await choferServicio.iniciarViaje(
            req.usuarioFirebase.uid
        );

        return res.json(
            conHoraServidor({
                mensaje: "Viaje iniciado",
                ...recorrido,
            })
        );

    } catch (error) {

        return responderError(res, error, "iniciar viaje");

    }

};


// =========================================================
// FINALIZAR RECORRIDO ACTUAL (la jornada sigue activa)
// POST /api/chofer/recorrido/finalizar
// =========================================================

const finalizarRecorridoActual = async (req, res) => {

    try {

        const recorrido =
            await choferServicio.finalizarRecorridoActual(
                req.usuarioFirebase.uid
            );

        return res.json(
            conHoraServidor({
                mensaje: "Viaje finalizado",
                ...recorrido,
            })
        );

    } catch (error) {

        return responderError(res, error, "finalizar recorrido");

    }

};


// =========================================================
// LEGADO: INICIAR RECORRIDO
// POST /api/chofer/iniciar
// =========================================================

const iniciarRecorrido = async (req, res) => {

    try {

        const recorrido = await choferServicio.iniciarRecorrido(
            req.usuarioFirebase.uid
        );

        return res.status(201).json(
            conHoraServidor({
                mensaje: "Recorrido iniciado correctamente",
                ...recorrido,
            })
        );

    } catch (error) {

        return responderError(res, error, "iniciar recorrido");

    }

};


// =========================================================
// LEGADO: FINALIZAR RECORRIDO
// POST /api/chofer/finalizar
// =========================================================

const finalizarRecorrido = async (req, res) => {

    try {

        const recorrido = await choferServicio.finalizarRecorrido(
            req.usuarioFirebase.uid
        );

        return res.json(
            conHoraServidor({
                mensaje: "Recorrido finalizado correctamente",
                ...recorrido,
            })
        );

    } catch (error) {

        return responderError(res, error, "finalizar recorrido");

    }

};


// =========================================================
// LEGADO: ESPERA EN PARADA
// POST /api/chofer/espera   body: { minutos }
// DELETE /api/chofer/espera
// =========================================================

const programarEspera = async (req, res) => {

    try {

        const espera = await choferServicio.programarEspera(
            req.usuarioFirebase.uid,
            req.body.minutos
        );

        return res.status(201).json(
            conHoraServidor({
                mensaje: "Salida programada correctamente",
                ...espera,
            })
        );

    } catch (error) {

        return responderError(res, error, "programar espera");

    }

};


const cancelarEspera = async (req, res) => {

    try {

        await choferServicio.cancelarEspera(
            req.usuarioFirebase.uid
        );

        return res.json(
            conHoraServidor({
                mensaje: "Salida cancelada correctamente",
            })
        );

    } catch (error) {

        return responderError(res, error, "cancelar espera");

    }

};


// =========================================================
// HISTORIAL
// GET /api/chofer/historial
// =========================================================

const obtenerHistorial = async (req, res) => {

    try {

        const historial = await choferServicio.obtenerHistorial(
            req.usuarioFirebase.uid
        );

        return res.json(historial);

    } catch (error) {

        return responderError(res, error, "historial");

    }

};


// =========================================================
// INCIDENTES
// POST /api/chofer/incidente   body: { tipo, mensaje }
// DELETE /api/chofer/incidente
// =========================================================

const reportarIncidente = async (req, res) => {

    try {

        const incidente = await choferServicio.reportarIncidente(
            req.usuarioFirebase.uid,
            req.body.tipo,
            req.body.mensaje
        );

        return res.status(201).json(
            conHoraServidor({
                mensaje: "Incidente reportado",
                ...incidente,
            })
        );

    } catch (error) {

        return responderError(res, error, "reportar incidente");

    }

};


const limpiarIncidente = async (req, res) => {

    try {

        await choferServicio.limpiarIncidente(
            req.usuarioFirebase.uid
        );

        return res.json(
            conHoraServidor({
                mensaje: "Incidente resuelto",
            })
        );

    } catch (error) {

        return responderError(res, error, "limpiar incidente");

    }

};


module.exports = {

    obtenerUnidadAsignada,
    obtenerRecorridoActual,

    programarSalida,
    cambiarSalida,
    cancelarSalidaProgramada,
    iniciarViaje,
    finalizarRecorridoActual,

    iniciarRecorrido,
    finalizarRecorrido,
    programarEspera,
    cancelarEspera,

    obtenerHistorial,
    reportarIncidente,
    limpiarIncidente,

};
