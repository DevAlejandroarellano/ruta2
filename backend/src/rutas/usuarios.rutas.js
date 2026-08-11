const express = require("express");

const router = express.Router();

const usuariosControlador = require(
  "../controladores/usuarios.controlador"
);

const {
  verificarTokenFirebase,
} = require(
  "../middlewares/authFirebase.middleware"
);

router.get(
  "/perfil",
  verificarTokenFirebase,
  usuariosControlador.obtenerPerfil
);

router.put(
  "/perfil",
  verificarTokenFirebase,
  usuariosControlador.actualizarPerfil
);

module.exports = router;