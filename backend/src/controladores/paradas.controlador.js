const paradasServicio = require("../servicios/paradas.servicio");

const obtenerTodasLasParadas = async (req, res) => {
  try {
    const paradas = await paradasServicio.obtenerParadas();

    res.json(paradas);

  } catch (error) {
    console.error(error);

    res.status(500).json({
      mensaje: "Error obteniendo paradas",
    });
  }
};

const obtenerParadasPorRuta = async (req, res) => {
  try {
    const rutaId = req.params.id;

    const paradas =
      await paradasServicio.obtenerParadasPorRuta(rutaId);

    res.json(paradas);

  } catch (error) {
    console.error(error);

    res.status(500).json({
      mensaje: "Error obteniendo paradas por ruta",
    });
  }
};

module.exports = {
  obtenerTodasLasParadas,
  obtenerParadasPorRuta,
};