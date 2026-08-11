const express = require("express");

const router = express.Router();

const jornadasControlador = require(
    "../controladores/jornadas.controlador"
);

const {
    verificarTokenFirebase,
} = require("../middlewares/authFirebase.middleware");

const {
    autorizarRoles,
} = require("../middlewares/autorizarRoles.middleware");


// Todas las rutas de jornadas requieren token + rol chofer/admin.
router.use(
    verificarTokenFirebase,
    autorizarRoles(["chofer", "admin"])
);


// =========================================================
// Iniciar jornada
// POST /api/jornadas/iniciar
// =========================================================

router.post(
    "/iniciar",
    jornadasControlador.iniciarJornada
);


// =========================================================
// Jornada activa del chofer autenticado (o null)
// GET /api/jornadas/activa
// =========================================================

router.get(
    "/activa",
    jornadasControlador.obtenerJornadaActiva
);


// =========================================================
// Finalizar jornada
// POST /api/jornadas/:id/finalizar
// =========================================================

router.post(
    "/:id/finalizar",
    jornadasControlador.finalizarJornada
);


module.exports = router;
