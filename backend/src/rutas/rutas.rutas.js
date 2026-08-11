const express = require("express");

const router = express.Router();

const rutasControlador = require("../controladores/rutas.controlador");
const paradasControlador = require("../controladores/paradas.controlador");

// GET /api/rutas
router.get("/", rutasControlador.obtenerTodasLasRutas);

// GET /api/rutas/:id/paradas
router.get("/:id/paradas", paradasControlador.obtenerParadasPorRuta);

module.exports = router;