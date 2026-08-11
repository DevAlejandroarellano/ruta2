const express = require("express");

const router = express.Router();

const paradasControlador = require("../controladores/paradas.controlador");

router.get("/", paradasControlador.obtenerTodasLasParadas);

module.exports = router;