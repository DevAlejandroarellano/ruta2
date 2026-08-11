const {
    firebaseAuth
  } = require("../configuracion/firebaseAdmin");
  
  const verificarTokenFirebase = async (
    req,
    res,
    next
  ) => {
    try {
      const encabezado = req.headers.authorization;
  
      if (
        !encabezado ||
        !encabezado.startsWith("Bearer ")
      ) {
        return res.status(401).json({
          mensaje: "Token no enviado",
        });
      }
  
      const token = encabezado.split(" ")[1];
  
      const usuarioDecodificado =
        await firebaseAuth.verifyIdToken(token);
  
      req.usuarioFirebase = usuarioDecodificado;
  
      next();
  
    } catch (error) {
      console.error(
        "Error verificando token Firebase:",
        error
      );
  
      return res.status(401).json({
        mensaje: "Token inválido o expirado",
      });
    }
  };
  
  module.exports = {
    verificarTokenFirebase,
  };