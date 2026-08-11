const pool = require("../basedatos/conexion");

const obtenerParadas = async () => {
  const resultado = await pool.query(`
    SELECT *
    FROM paradas
    ORDER BY orden ASC
  `);

  return resultado.rows;
};

const obtenerParadasPorRuta = async (rutaId) => {
  const resultado = await pool.query(
    `
    SELECT *
    FROM paradas
    WHERE ruta_id = $1
    ORDER BY orden ASC
    `,
    [rutaId]
  );

  return resultado.rows;
};

module.exports = {
  obtenerParadas,
  obtenerParadasPorRuta,
};