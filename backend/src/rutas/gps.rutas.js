const express = require("express");

const router = express.Router();

const gpsControlador = require(
  "../controladores/gps.controlador"
);

const {
  verificarTokenFirebase,
} = require(
  "../middlewares/authFirebase.middleware"
);

const {
  autorizarRoles,
} = require(
  "../middlewares/autorizarRoles.middleware"
);


// =========================================================
// UBICACION PARA ESTUDIANTES
// =========================================================

router.get(
  "/unidades/:unidadId/ubicacion",
  gpsControlador.obtenerUbicacionUnidad
);


// =========================================================
// ACTUALIZAR GPS REAL
// Solo chofer o admin
// =========================================================

router.put(
  "/actualizar",
  verificarTokenFirebase,
  autorizarRoles([
    "chofer",
    "admin",
  ]),
  gpsControlador.actualizarUbicacion
);


module.exports = router;