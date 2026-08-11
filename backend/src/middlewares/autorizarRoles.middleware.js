const usuariosServicio = require(
    "../servicios/usuarios.servicio"
  );
  
  
  // =========================================================
  // AUTORIZAR POR ROL DE USUARIO
  // =========================================================
  
  const autorizarRoles = (
    rolesPermitidos = []
  ) => {
    return async (
      req,
      res,
      next
    ) => {
      try {
        if (
          !req.usuarioFirebase
        ) {
          return res.status(401).json({
            mensaje:
              "Usuario no autenticado",
          });
        }
  
        const usuario =
          await usuariosServicio
            .obtenerOCrearUsuario(
              req.usuarioFirebase
            );
  
        if (
          !usuario
        ) {
          return res.status(401).json({
            mensaje:
              "Usuario no encontrado",
          });
        }
  
        req.usuarioSistema =
          usuario;
  
        if (
          !rolesPermitidos.includes(
            usuario.rol_usuario
          )
        ) {
          return res.status(403).json({
            mensaje:
              "No tienes permiso para realizar esta accion",
          });
        }
  
        next();
  
      } catch (error) {
        console.error(
          "Error autorizando rol de usuario:",
          error
        );
  
        return res.status(500).json({
          mensaje:
            "Error validando permisos del usuario",
        });
      }
    };
  };
  
  
  // =========================================================
  // EXPORTACIONES
  // =========================================================
  
  module.exports = {
    autorizarRoles,
  };