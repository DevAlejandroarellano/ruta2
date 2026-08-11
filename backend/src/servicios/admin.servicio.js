const pool = require("../basedatos/conexion");


const ROLES = ["estudiante", "chofer", "admin"];



// =========================================================
// LISTAR USUARIOS
// =========================================================

const listarUsuarios = async () => {

    const resultado = await pool.query(
        `
        SELECT
            firebase_uid,
            nombre,
            correo,
            rol_usuario,
            tipo_usuario

        FROM usuarios

        ORDER BY
            CASE rol_usuario
                WHEN 'admin' THEN 0
                WHEN 'chofer' THEN 1
                ELSE 2
            END,
            nombre
        `
    );

    return resultado.rows;

};



// =========================================================
// CAMBIAR ROL DE UN USUARIO
// =========================================================

const cambiarRol = async (
    firebaseUid,
    rol
) => {

    if (!ROLES.includes(rol)) {
        throw new Error("Rol no válido");
    }

    const cliente = await pool.connect();

    try {

        await cliente.query("BEGIN");

        const actualizado = await cliente.query(
            `
            UPDATE usuarios

            SET rol_usuario = $2

            WHERE firebase_uid = $1

            RETURNING firebase_uid, nombre, correo, rol_usuario, tipo_usuario
            `,
            [firebaseUid, rol]
        );

        if (actualizado.rows.length === 0) {
            await cliente.query("ROLLBACK");
            throw new Error("Usuario no encontrado");
        }

        // Si deja de ser chofer/admin, quitarle cualquier unidad asignada
        if (rol !== "chofer" && rol !== "admin") {
            await cliente.query(
                `UPDATE unidades SET chofer_uid = NULL WHERE chofer_uid = $1`,
                [firebaseUid]
            );
        }

        await cliente.query("COMMIT");

        return actualizado.rows[0];

    } catch (error) {
        await cliente.query("ROLLBACK").catch(() => {});
        throw error;
    } finally {
        cliente.release();
    }

};



// =========================================================
// LISTAR UNIDADES CON SU CHOFER
// =========================================================

const listarUnidades = async () => {

    const resultado = await pool.query(
        `
        SELECT
            u.id,
            u.nombre,
            u.estado,
            u.chofer_uid,
            r.nombre AS ruta_nombre,
            r.color AS ruta_color,
            c.nombre AS chofer_nombre,
            c.correo AS chofer_correo

        FROM unidades u

        INNER JOIN rutas r
            ON r.id = u.ruta_id

        LEFT JOIN usuarios c
            ON c.firebase_uid = u.chofer_uid

        ORDER BY u.id
        `
    );

    return resultado.rows;

};



// =========================================================
// ASIGNAR / QUITAR CHOFER DE UNA UNIDAD
// =========================================================

const asignarChofer = async (
    unidadId,
    choferUid
) => {

    const id = Number(unidadId);

    if (!Number.isInteger(id) || id <= 0) {
        throw new Error("Unidad no válida");
    }

    const cliente = await pool.connect();

    try {

        await cliente.query("BEGIN");

        const unidad = await cliente.query(
            `SELECT id FROM unidades WHERE id = $1`,
            [id]
        );

        if (unidad.rows.length === 0) {
            await cliente.query("ROLLBACK");
            throw new Error("Unidad no encontrada");
        }

        if (choferUid) {

            const usuario = await cliente.query(
                `SELECT rol_usuario FROM usuarios WHERE firebase_uid = $1`,
                [choferUid]
            );

            if (usuario.rows.length === 0) {
                await cliente.query("ROLLBACK");
                throw new Error("Usuario no encontrado");
            }

            const rol = usuario.rows[0].rol_usuario;

            if (rol !== "chofer" && rol !== "admin") {
                await cliente.query("ROLLBACK");
                throw new Error("El usuario debe tener rol de chofer");
            }

            // Un chofer solo puede estar en una unidad: liberarlo de otras
            await cliente.query(
                `UPDATE unidades SET chofer_uid = NULL WHERE chofer_uid = $1 AND id <> $2`,
                [choferUid, id]
            );

        }

        await cliente.query(
            `UPDATE unidades SET chofer_uid = $2 WHERE id = $1`,
            [id, choferUid || null]
        );

        await cliente.query("COMMIT");

        return { ok: true };

    } catch (error) {
        await cliente.query("ROLLBACK").catch(() => {});
        throw error;
    } finally {
        cliente.release();
    }

};



// =========================================================
// LISTAR JORNADAS (solo lectura, supervision)
//
// filtro estado: 'activa' | 'finalizada' | undefined (todas)
// =========================================================

const listarJornadas = async (estado) => {

    if (
        estado !== undefined &&
        estado !== "activa" &&
        estado !== "finalizada"
    ) {
        throw new Error("Estado de jornada no válido");
    }

    const resultado = await pool.query(
        `
        SELECT
            j.id,
            j.estado,
            j.inicio,
            j.fin,
            j.unidad_id,
            u.nombre AS unidad_nombre,
            r.nombre AS ruta_nombre,
            c.nombre AS chofer_nombre,
            c.correo AS chofer_correo,
            (
                SELECT COUNT(*)::int
                FROM recorridos rec
                WHERE rec.jornada_id = j.id
            ) AS total_recorridos

        FROM jornadas j

        INNER JOIN unidades u ON u.id = j.unidad_id
        INNER JOIN rutas r ON r.id = u.ruta_id
        LEFT JOIN usuarios c ON c.firebase_uid = j.chofer_uid

        WHERE ($1::text IS NULL OR j.estado = $1)

        ORDER BY j.inicio DESC

        LIMIT 100
        `,
        [estado ?? null]
    );

    return resultado.rows;

};



// =========================================================
// LISTAR RECORRIDOS (solo lectura, supervision)
//
// filtros opcionales: jornadaId, unidadId
// =========================================================

const listarRecorridos = async ({
    jornadaId,
    unidadId,
} = {}) => {

    const jId = jornadaId ? Number(jornadaId) : null;
    const uId = unidadId ? Number(unidadId) : null;

    if (jornadaId && (!Number.isInteger(jId) || jId <= 0)) {
        throw new Error("Jornada no válida");
    }

    if (unidadId && (!Number.isInteger(uId) || uId <= 0)) {
        throw new Error("Unidad no válida");
    }

    const resultado = await pool.query(
        `
        SELECT
            rec.id,
            rec.estado,
            rec.direccion,
            rec.jornada_id,
            rec.unidad_id,
            rec.hora_programada_salida,
            rec.hora_inicio_real,
            rec.hora_llegada_destino,
            rec.fecha_inicio,
            rec.fecha_fin,
            po.nombre AS origen_nombre,
            pd.nombre AS destino_nombre,
            u.nombre AS unidad_nombre,
            r.nombre AS ruta_nombre,
            c.nombre AS chofer_nombre

        FROM recorridos rec

        INNER JOIN unidades u ON u.id = rec.unidad_id
        INNER JOIN rutas r ON r.id = u.ruta_id
        LEFT JOIN paradas po ON po.id = rec.origen_parada_id
        LEFT JOIN paradas pd ON pd.id = rec.destino_parada_id
        LEFT JOIN usuarios c ON c.firebase_uid = rec.chofer_uid

        WHERE ($1::int IS NULL OR rec.jornada_id = $1)
          AND ($2::int IS NULL OR rec.unidad_id = $2)

        ORDER BY rec.fecha_inicio DESC

        LIMIT 200
        `,
        [jId, uId]
    );

    return resultado.rows;

};



module.exports = {
    listarUsuarios,
    cambiarRol,
    listarUnidades,
    asignarChofer,
    listarJornadas,
    listarRecorridos,
};
