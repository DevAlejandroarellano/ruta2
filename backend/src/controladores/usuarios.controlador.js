const usuariosServicio = require(
  "../servicios/usuarios.servicio"
);

const { horaServidor } = require("../utilidades/tiempo");

const obtenerPerfil = async (req, res) => {
  try {
    const usuarioFirebase = req.usuarioFirebase;

    const usuario =
      await usuariosServicio.obtenerOCrearUsuario(
        usuarioFirebase
      );

    // horaServidor: el perfil es la PRIMERA llamada de las apps
    // al arrancar; asi el offset del reloj queda sincronizado
    // desde el inicio (hallazgo I20).
    res.json({ ...usuario, horaServidor: horaServidor() });

  } catch (error) {
    console.error(
      "Error obteniendo perfil de usuario:",
      error
    );

    res.status(500).json({
      mensaje: "Error obteniendo perfil de usuario",
    });
  }
};

const actualizarPerfil = async (req, res) => {
  try {
    const firebaseUid = req.usuarioFirebase.uid;

    const {
      tipoUsuario,
      rutaFavoritaId
    } = req.body;

    const actualizarTipoUsuario =
      Object.prototype.hasOwnProperty.call(
        req.body,
        "tipoUsuario"
      );

    const actualizarRutaFavorita =
      Object.prototype.hasOwnProperty.call(
        req.body,
        "rutaFavoritaId"
      );

    if (
      !actualizarTipoUsuario &&
      !actualizarRutaFavorita
    ) {
      return res.status(400).json({
        mensaje: "No se enviaron datos para actualizar",
      });
    }

    const tiposPermitidos = [
      "estudiante",
      "general",
      "adulto_mayor"
    ];

    if (
      actualizarTipoUsuario &&
      !tiposPermitidos.includes(tipoUsuario)
    ) {
      return res.status(400).json({
        mensaje: "Tipo de usuario no válido",
      });
    }

    if (
      actualizarRutaFavorita &&
      rutaFavoritaId !== null &&
      (
        !Number.isInteger(rutaFavoritaId) ||
        rutaFavoritaId <= 0
      )
    ) {
      return res.status(400).json({
        mensaje: "Ruta favorita no válida",
      });
    }

    const usuarioActualizado =
      await usuariosServicio.actualizarPerfilUsuario(
        firebaseUid,
        tipoUsuario,
        rutaFavoritaId,
        actualizarTipoUsuario,
        actualizarRutaFavorita
      );

    if (!usuarioActualizado) {
      return res.status(404).json({
        mensaje: "Usuario no encontrado",
      });
    }

    res.json(usuarioActualizado);

  } catch (error) {
    console.error(
      "Error actualizando perfil de usuario:",
      error
    );

    if (error.code === "23503") {
      return res.status(400).json({
        mensaje: "La ruta seleccionada no existe",
      });
    }

    res.status(500).json({
      mensaje: "Error actualizando perfil de usuario",
    });
  }
};

module.exports = {
  obtenerPerfil,
  actualizarPerfil,
};