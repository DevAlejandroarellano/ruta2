const express = require("express");

const router = express.Router();

const adminControlador = require("../controladores/admin.controlador");

const {
    verificarTokenFirebase,
} = require("../middlewares/authFirebase.middleware");

const {
    autorizarRoles,
} = require("../middlewares/autorizarRoles.middleware");



// Todas las rutas de admin requieren token + rol admin
router.use(verificarTokenFirebase);
router.use(autorizarRoles(["admin"]));



// Usuarios
router.get("/usuarios", adminControlador.listarUsuarios);
router.put("/usuarios/:uid/rol", adminControlador.cambiarRol);


// Unidades
router.get("/unidades", adminControlador.listarUnidades);
router.put("/unidades/:id/chofer", adminControlador.asignarChofer);


// Supervision (solo lectura): jornadas y recorridos.
// Agregados en Fase 6 como excepcion documentada: el panel web
// de supervision no podia mostrarlos con el contrato anterior.
router.get("/jornadas", adminControlador.listarJornadas);
router.get("/recorridos", adminControlador.listarRecorridos);



module.exports = router;
