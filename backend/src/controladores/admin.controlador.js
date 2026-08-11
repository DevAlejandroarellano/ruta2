const adminServicio = require("../servicios/admin.servicio");



// GET /api/admin/usuarios
const listarUsuarios = async (req, res) => {
    try {
        const usuarios = await adminServicio.listarUsuarios();
        return res.json(usuarios);
    } catch (error) {
        console.error("Error listando usuarios:", error.message);
        return res.status(500).json({ mensaje: "Error obteniendo usuarios" });
    }
};



// PUT /api/admin/usuarios/:uid/rol   body: { rol }
const cambiarRol = async (req, res) => {
    try {
        const usuario = await adminServicio.cambiarRol(
            req.params.uid,
            req.body.rol
        );
        return res.json({ mensaje: "Rol actualizado", usuario });
    } catch (error) {
        console.error("Error cambiando rol:", error.message);
        return res.status(400).json({ mensaje: error.message });
    }
};



// GET /api/admin/unidades
const listarUnidades = async (req, res) => {
    try {
        const unidades = await adminServicio.listarUnidades();
        return res.json(unidades);
    } catch (error) {
        console.error("Error listando unidades:", error.message);
        return res.status(500).json({ mensaje: "Error obteniendo unidades" });
    }
};



// PUT /api/admin/unidades/:id/chofer   body: { choferUid }
const asignarChofer = async (req, res) => {
    try {
        await adminServicio.asignarChofer(
            req.params.id,
            req.body.choferUid ?? null
        );
        return res.json({ mensaje: "Asignación actualizada" });
    } catch (error) {
        console.error("Error asignando chofer:", error.message);
        return res.status(400).json({ mensaje: error.message });
    }
};



// GET /api/admin/jornadas?estado=activa|finalizada
const listarJornadas = async (req, res) => {
    try {
        const jornadas = await adminServicio.listarJornadas(
            req.query.estado
        );
        return res.json(jornadas);
    } catch (error) {
        console.error("Error listando jornadas:", error.message);
        return res.status(400).json({
            error: error.message,
            mensaje: error.message,
        });
    }
};



// GET /api/admin/recorridos?jornadaId=&unidadId=
const listarRecorridos = async (req, res) => {
    try {
        const recorridos = await adminServicio.listarRecorridos({
            jornadaId: req.query.jornadaId,
            unidadId: req.query.unidadId,
        });
        return res.json(recorridos);
    } catch (error) {
        console.error("Error listando recorridos:", error.message);
        return res.status(400).json({
            error: error.message,
            mensaje: error.message,
        });
    }
};



module.exports = {
    listarUsuarios,
    cambiarRol,
    listarUnidades,
    asignarChofer,
    listarJornadas,
    listarRecorridos,
};
