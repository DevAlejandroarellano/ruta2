const pool = require("../basedatos/conexion");

const obtenerOCrearUsuario = async (usuarioFirebase) => {
  const firebaseUid = usuarioFirebase.uid;

  const correo = usuarioFirebase.email;

  const nombre =
    usuarioFirebase.name ||
    usuarioFirebase.email ||
    "Usuario Ruta Durango";

  const usuarioExistente = await pool.query(
    `
    SELECT *
    FROM usuarios
    WHERE firebase_uid = $1
    `,
    [firebaseUid]
  );

  if (usuarioExistente.rows.length > 0) {
    return usuarioExistente.rows[0];
  }

  // ON CONFLICT: dos peticiones simultaneas del mismo usuario
  // nuevo (p.ej. doble arranque de la app tras el registro en
  // Firebase) no deben producir un error de clave duplicada.
  const nuevoUsuario = await pool.query(
    `
    INSERT INTO usuarios (
      firebase_uid,
      nombre,
      correo
    )
    VALUES ($1, $2, $3)
    ON CONFLICT (firebase_uid) DO NOTHING
    RETURNING *
    `,
    [
      firebaseUid,
      nombre,
      correo
    ]
  );

  if (nuevoUsuario.rows.length > 0) {
    return nuevoUsuario.rows[0];
  }

  // Otro proceso gano la carrera: leer la fila ya creada.
  const usuarioCreado = await pool.query(
    `
    SELECT *
    FROM usuarios
    WHERE firebase_uid = $1
    `,
    [firebaseUid]
  );

  return usuarioCreado.rows[0];
};

const actualizarPerfilUsuario = async (
  firebaseUid,
  tipoUsuario,
  rutaFavoritaId,
  actualizarTipoUsuario,
  actualizarRutaFavorita
) => {
  const resultado = await pool.query(
    `
    UPDATE usuarios
    SET
      tipo_usuario = CASE
        WHEN $1 = TRUE
        THEN $2
        ELSE tipo_usuario
      END,

      ruta_favorita_id = CASE
        WHEN $3 = TRUE
        THEN $4
        ELSE ruta_favorita_id
      END

    WHERE firebase_uid = $5

    RETURNING *
    `,
    [
      actualizarTipoUsuario,
      tipoUsuario,
      actualizarRutaFavorita,
      rutaFavoritaId,
      firebaseUid
    ]
  );

  return resultado.rows[0];
};

module.exports = {
  obtenerOCrearUsuario,
  actualizarPerfilUsuario,
};