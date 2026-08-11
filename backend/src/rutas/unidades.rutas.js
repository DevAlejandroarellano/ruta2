const express = require(
  "express"
);


const router =
  express.Router();


const unidadesControlador = require(
  "../controladores/unidades.controlador"
);


// =========================================================
// OBTENER TODAS LAS UNIDADES
// =========================================================

router.get(
  "/",
  unidadesControlador
    .obtenerTodasLasUnidades
);


// =========================================================
// OBTENER SIGUIENTE PARADA DE UNA UNIDAD
// =========================================================

router.get(
  "/:id/siguiente-parada",
  unidadesControlador
    .obtenerSiguienteParada
);


// =========================================================
// OBTENER ESTIMACIÓN DE LLEGADA
// =========================================================

router.get(
  "/:id/estimacion",
  unidadesControlador
    .obtenerEstimacionUnidad
);


// =========================================================
// EXPORTAR ROUTER
// =========================================================

module.exports = router;