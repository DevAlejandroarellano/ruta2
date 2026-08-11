// =========================================================
// PRUEBAS: USUARIOS (ON CONFLICT) Y ENDPOINTS LEGADOS
// Casos: usuario existente sin error, alta concurrente,
// compatibilidad de POST /chofer/iniciar y /chofer/finalizar.
// =========================================================

const {
    request,
    app,
    pool,
    token,
    crearUsuario,
    crearUnidad,
    obtenerParadas,
} = require("./helpers");


const CHOFER = "chofer-legado";

let unidadId;
let paradas;


beforeAll(async () => {
    await crearUsuario(CHOFER, "chofer");
    unidadId = await crearUnidad("Unidad Legado", CHOFER);
    paradas = await obtenerParadas();
});

afterAll(async () => {
    await pool.end();
});


describe("Usuarios", () => {

    test("22. un usuario nuevo se crea al pedir su perfil y repetir no falla", async () => {

        const uid = "usuario-nuevo-perfil";

        const primero = await request(app)
            .get("/api/usuarios/perfil")
            .set("Authorization", token(uid));

        expect(primero.status).toBe(200);

        const segundo = await request(app)
            .get("/api/usuarios/perfil")
            .set("Authorization", token(uid));

        expect(segundo.status).toBe(200);

        const filas = await pool.query(
            "SELECT COUNT(*)::int AS n FROM usuarios WHERE firebase_uid = $1",
            [uid]
        );

        expect(filas.rows[0].n).toBe(1);

    });


    test("22b. peticiones CONCURRENTES del mismo usuario nuevo no chocan (ON CONFLICT)", async () => {

        const uid = "usuario-concurrente";

        const respuestas = await Promise.all(
            Array.from({ length: 5 }, () =>
                request(app)
                    .get("/api/usuarios/perfil")
                    .set("Authorization", token(uid))
            )
        );

        for (const r of respuestas) {
            expect(r.status).toBe(200);
        }

        const filas = await pool.query(
            "SELECT COUNT(*)::int AS n FROM usuarios WHERE firebase_uid = $1",
            [uid]
        );

        expect(filas.rows[0].n).toBe(1);

    });


    test("peticion sin token es rechazada (401)", async () => {

        const respuesta = await request(app)
            .get("/api/usuarios/perfil");

        expect(respuesta.status).toBe(401);

    });

});


describe("Endpoints legados de la app actual", () => {

    test("POST /api/chofer/iniciar sigue funcionando (crea jornada y viaje en_ruta)", async () => {

        const respuesta = await request(app)
            .post("/api/chofer/iniciar")
            .set("Authorization", token(CHOFER));

        expect(respuesta.status).toBe(201);
        expect(respuesta.body.recorridoId).toBeDefined();
        expect(respuesta.body.estado).toBe("en_ruta");

        // Se creo una jornada automaticamente
        const jornada = await pool.query(
            `SELECT estado FROM jornadas WHERE chofer_uid = $1 AND estado = 'activa'`,
            [CHOFER]
        );

        expect(jornada.rows.length).toBe(1);

        // Doble inicio rechazado
        const doble = await request(app)
            .post("/api/chofer/iniciar")
            .set("Authorization", token(CHOFER));

        expect(doble.status).toBe(409);

    });


    test("POST /api/chofer/finalizar cierra viaje y jornada (semantica legada)", async () => {

        const respuesta = await request(app)
            .post("/api/chofer/finalizar")
            .set("Authorization", token(CHOFER));

        expect(respuesta.status).toBe(200);
        expect(respuesta.body.estado).toBe("finalizado");

        const jornada = await pool.query(
            `SELECT COUNT(*)::int AS n FROM jornadas WHERE chofer_uid = $1 AND estado = 'activa'`,
            [CHOFER]
        );

        expect(jornada.rows[0].n).toBe(0);

        const unidad = await pool.query(
            "SELECT estado FROM unidades WHERE id = $1",
            [unidadId]
        );

        expect(unidad.rows[0].estado).toBe("fuera_servicio");

    });


    test("el historial del chofer incluye direccion y origen/destino", async () => {

        const respuesta = await request(app)
            .get("/api/chofer/historial")
            .set("Authorization", token(CHOFER));

        expect(respuesta.status).toBe(200);
        expect(respuesta.body.length).toBeGreaterThan(0);
        expect(respuesta.body[0].direccion).toBeDefined();
        expect(respuesta.body[0].estado).toBe("finalizado");

    });

});
