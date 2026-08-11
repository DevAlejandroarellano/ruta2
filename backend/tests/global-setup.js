// =========================================================
// GLOBAL SETUP DE JEST
//
// Recrea la base de datos de prueba desde cero:
//   1. DROP/CREATE ruta_durango_test
//   2. schema.sql (tablas base + seed real de la Ruta Azul)
//   3. migraciones 001..007 en orden
//
// Esto valida ademas que la cadena completa de migraciones
// se aplica limpia sobre una instalacion nueva.
// =========================================================

const fs = require("fs");
const path = require("path");
const { Client } = require("pg");

require("dotenv").config({
    path: path.join(__dirname, "..", ".env"),
});


const BD_PRUEBA = "ruta_durango_test";


// =========================================================
// PROTECCION: las pruebas SOLO corren contra PostgreSQL LOCAL.
//
// Este setup hace DROP/CREATE DATABASE con las credenciales del
// .env; si el .env apuntara a Supabase (produccion), jest
// intentaria destruir/crear bases en la nube. Se aborta ANTES
// de conectar a nada.
// =========================================================

const HOSTS_LOCALES = ["localhost", "127.0.0.1", "::1"];

if (
    !HOSTS_LOCALES.includes(
        String(process.env.DB_HOST || "").trim().toLowerCase()
    )
) {
    throw new Error(
        `PROTECCION DE PRUEBAS: DB_HOST="${process.env.DB_HOST}" no es local. ` +
        "Las suites solo pueden ejecutarse contra PostgreSQL LOCAL " +
        "(localhost/127.0.0.1). Si el .env apunta a Supabase/produccion, " +
        "restaura los valores locales antes de correr jest."
    );
}


const credenciales = (database) => ({
    user: process.env.DB_USUARIO,
    password: process.env.DB_PASSWORD,
    host: process.env.DB_HOST,
    port: process.env.DB_PUERTO,
    database,
});


module.exports = async () => {

    // 1. Recrear la BD de prueba
    const admin = new Client(credenciales("postgres"));

    await admin.connect();

    await admin.query(
        `DROP DATABASE IF EXISTS ${BD_PRUEBA} WITH (FORCE)`
    );

    await admin.query(
        `CREATE DATABASE ${BD_PRUEBA}`
    );

    await admin.end();


    // 2. schema.sql + migraciones en orden
    const rutaSql = path.join(
        __dirname, "..", "src", "basedatos", "sql"
    );

    const archivos = [
        path.join(rutaSql, "schema.sql"),
        ...fs
            .readdirSync(path.join(rutaSql, "migraciones"))
            .filter((archivo) => archivo.match(/^\d{3}_.*\.sql$/))
            .filter((archivo) => !archivo.includes("rollback"))
            .sort()
            .map((archivo) =>
                path.join(rutaSql, "migraciones", archivo)
            ),
    ];

    const db = new Client(credenciales(BD_PRUEBA));

    await db.connect();

    for (const archivo of archivos) {

        const sql = fs.readFileSync(archivo, "utf8");

        try {

            await db.query(sql);

        } catch (error) {

            await db.end();

            throw new Error(
                `Fallo aplicando ${path.basename(archivo)}: ${error.message}`
            );

        }

    }

    await db.end();

    console.log(
        `\nBase de prueba ${BD_PRUEBA} creada (schema + ${archivos.length - 1} migraciones)`
    );

};
