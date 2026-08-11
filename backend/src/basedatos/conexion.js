const { Pool } = require("pg");

require("dotenv").config();

const pool = new Pool({
  user: process.env.DB_USUARIO,
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST,
  port: process.env.DB_PUERTO,
  database: process.env.DB_NOMBRE,

  // SSL: obligatorio con Supabase (DB_SSL=true en produccion);
  // el PostgreSQL local sigue funcionando sin definirla.
  ssl:
    process.env.DB_SSL === "true"
      ? { rejectUnauthorized: false }
      : undefined,

  // Tamano maximo del pool: acotado para respetar el limite de
  // conexiones del plan de Supabase (default razonable: 10).
  max: Number(process.env.DB_POOL_MAX) || 10,
});

// Un cliente INACTIVO del pool puede fallar (reinicio de PostgreSQL,
// suspension del equipo, corte de red). Sin este listener, pg emite
// 'error' sin handler y Node TERMINA el proceso completo.
// Aqui solo se registra: las consultas activas ya manejan sus errores.
pool.on("error", (error) => {
  console.error(
    "Error en cliente inactivo del pool PostgreSQL:",
    error.message
  );
});

module.exports = pool;