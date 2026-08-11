// =========================================================
// AYUDAS COMPARTIDAS PARA LAS SUITES DE PRUEBA
// =========================================================

const request = require("supertest");

const app = require("../src/aplicacion");

const pool = require("../src/basedatos/conexion");


// Token de prueba para el mock de Firebase.
const token = (uid) => `Bearer uid:${uid}`;


// Crea (o promueve) un usuario con el rol indicado.
const crearUsuario = async (uid, rol = "estudiante") => {

    await pool.query(
        `
        INSERT INTO usuarios (firebase_uid, nombre, correo, rol_usuario)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (firebase_uid)
        DO UPDATE SET rol_usuario = EXCLUDED.rol_usuario
        `,
        [uid, `Usuario ${uid}`, `${uid}@test.local`, rol]
    );

};


// Crea una unidad propia para la suite (evita interferencias
// entre suites) sobre la ruta seed (Ruta Azul, id 1).
const crearUnidad = async (nombre, choferUid = null) => {

    const resultado = await pool.query(
        `
        INSERT INTO unidades (ruta_id, nombre, estado, chofer_uid, fuente_gps)
        VALUES (1, $1, 'fuera_servicio', $2, 'real')
        RETURNING id
        `,
        [nombre, choferUid]
    );

    return resultado.rows[0].id;

};


// Paradas reales de la ruta seed, ordenadas.
const obtenerParadas = async () => {

    const resultado = await pool.query(
        `
        SELECT id, nombre, orden, latitud, longitud
        FROM paradas
        WHERE ruta_id = 1
        ORDER BY orden ASC
        `
    );

    return resultado.rows;

};


// Adelanta la salida programada del recorrido abierto de una
// unidad para simular que la hora ya llego (viaje en el tiempo
// del lado del SERVIDOR: el cliente no interviene).
const vencerSalida = async (unidadId) => {

    await pool.query(
        `
        UPDATE recorridos
        SET hora_programada_salida = NOW() - INTERVAL '1 second'
        WHERE unidad_id = $1
          AND estado = 'esperando_salida'
        `,
        [unidadId]
    );

};


module.exports = {
    request,
    app,
    pool,
    token,
    crearUsuario,
    crearUnidad,
    obtenerParadas,
    vencerSalida,
};
