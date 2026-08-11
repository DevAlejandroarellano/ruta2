const pool = require("../basedatos/conexion");

const obtenerRutas = async () => {
  try {
    const resultado = await pool.query(
      "SELECT * FROM rutas"
    );

    return resultado.rows;

  } catch (error) {
    console.error("Error obteniendo rutas:", error);

    throw error;
  }
};

module.exports = {
  obtenerRutas,
};