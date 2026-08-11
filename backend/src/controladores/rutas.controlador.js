const rutasServicio = require("../servicios/rutas.servicio");

const obtenerTodasLasRutas = async (req, res) => {
  try {
    const rutas = await rutasServicio.obtenerRutas();

    res.json(rutas);

  } catch (error) {
    console.error(error);

    res.status(500).json({
      mensaje: "Error obteniendo rutas",
    });
  }
};

module.exports = {
  obtenerTodasLasRutas,
};