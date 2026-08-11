const express = require("express");

const router = express.Router();

const choferControlador = require(
    "../controladores/chofer.controlador"
);

const {
    verificarTokenFirebase,
} = require("../middlewares/authFirebase.middleware");

const {
    autorizarRoles,
} = require("../middlewares/autorizarRoles.middleware");


// Todas las rutas del chofer requieren token + rol chofer/admin.
// La identidad SIEMPRE se deriva del token verificado
// (req.usuarioFirebase.uid); nunca del body.
router.use(
    verificarTokenFirebase,
    autorizarRoles(["chofer", "admin"])
);


// =========================================================
// Unidad asignada
// GET /api/chofer/unidad
// =========================================================

router.get(
    "/unidad",
    choferControlador.obtenerUnidadAsignada
);


// =========================================================
// Recorrido actual (estado oficial del backend)
// GET /api/chofer/recorrido
// =========================================================

router.get(
    "/recorrido",
    choferControlador.obtenerRecorridoActual
);


// =========================================================
// Salida programada (modelo nuevo)
// POST   /api/chofer/salida    { minutos, origenParadaId? }
// PUT    /api/chofer/salida    { minutos }
// DELETE /api/chofer/salida
// =========================================================

router.post(
    "/salida",
    choferControlador.programarSalida
);

router.put(
    "/salida",
    choferControlador.cambiarSalida
);

router.delete(
    "/salida",
    choferControlador.cancelarSalidaProgramada
);


// =========================================================
// Iniciar viaje ahora (antes de la hora programada)
// POST /api/chofer/salir
// =========================================================

router.post(
    "/salir",
    choferControlador.iniciarViaje
);


// =========================================================
// Finalizar el viaje actual (la jornada sigue activa)
// POST /api/chofer/recorrido/finalizar
// =========================================================

router.post(
    "/recorrido/finalizar",
    choferControlador.finalizarRecorridoActual
);


// =========================================================
// LEGADO (app movil actual; se retira en Fase 4)
// =========================================================

router.post(
    "/iniciar",
    choferControlador.iniciarRecorrido
);

router.post(
    "/finalizar",
    choferControlador.finalizarRecorrido
);

router.post(
    "/espera",
    choferControlador.programarEspera
);

router.delete(
    "/espera",
    choferControlador.cancelarEspera
);


// =========================================================
// Historial e incidentes
// =========================================================

router.get(
    "/historial",
    choferControlador.obtenerHistorial
);

router.post(
    "/incidente",
    choferControlador.reportarIncidente
);

router.delete(
    "/incidente",
    choferControlador.limpiarIncidente
);


module.exports = router;
