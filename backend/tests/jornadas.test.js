// =========================================================
// PRUEBAS: JORNADAS (Fase 2.2)
// Casos: iniciar jornada, impedir segunda jornada, finalizar
// jornada, estados invalidos, chofer sin unidad, jornada ajena.
// =========================================================

const {
    request,
    app,
    pool,
    token,
    crearUsuario,
    crearUnidad,
} = require("./helpers");


const CHOFER = "chofer-jornadas";
const CHOFER_SIN_UNIDAD = "chofer-sin-unidad";
const OTRO_CHOFER = "chofer-jornadas-b";

let unidadId;
let jornadaId;


beforeAll(async () => {
    await crearUsuario(CHOFER, "chofer");
    await crearUsuario(CHOFER_SIN_UNIDAD, "chofer");
    await crearUsuario(OTRO_CHOFER, "chofer");
    unidadId = await crearUnidad("Unidad Jornadas", CHOFER);
});

afterAll(async () => {
    await pool.end();
});


describe("Jornadas", () => {

    test("1. iniciar jornada crea una jornada activa", async () => {

        const respuesta = await request(app)
            .post("/api/jornadas/iniciar")
            .set("Authorization", token(CHOFER));

        expect(respuesta.status).toBe(201);
        expect(respuesta.body.jornada.estado).toBe("activa");
        expect(respuesta.body.jornada.unidadId).toBe(unidadId);
        expect(respuesta.body.horaServidor).toBeDefined();

        jornadaId = respuesta.body.jornada.jornadaId;

        // La unidad entra en servicio
        const unidad = await pool.query(
            "SELECT estado FROM unidades WHERE id = $1",
            [unidadId]
        );
        expect(unidad.rows[0].estado).toBe("en_servicio");

    });


    test("2. no se permite una segunda jornada activa", async () => {

        const respuesta = await request(app)
            .post("/api/jornadas/iniciar")
            .set("Authorization", token(CHOFER));

        expect(respuesta.status).toBe(409);
        expect(respuesta.body.error).toMatch(/jornada activa/i);

    });


    test("GET /api/jornadas/activa devuelve la jornada del chofer", async () => {

        const respuesta = await request(app)
            .get("/api/jornadas/activa")
            .set("Authorization", token(CHOFER));

        expect(respuesta.status).toBe(200);
        expect(respuesta.body.jornada.jornadaId).toBe(jornadaId);
        expect(respuesta.body.recorrido).toBeNull();
        expect(respuesta.body.horaServidor).toBeDefined();

    });


    test("finalizar jornada ajena es rechazado (403)", async () => {

        const respuesta = await request(app)
            .post(`/api/jornadas/${jornadaId}/finalizar`)
            .set("Authorization", token(OTRO_CHOFER));

        expect(respuesta.status).toBe(403);

    });


    test("3. finalizar jornada la cierra y saca la unidad de servicio", async () => {

        const respuesta = await request(app)
            .post(`/api/jornadas/${jornadaId}/finalizar`)
            .set("Authorization", token(CHOFER));

        expect(respuesta.status).toBe(200);
        expect(respuesta.body.jornada.estado).toBe("finalizada");
        expect(respuesta.body.jornada.fin).not.toBeNull();

        const unidad = await pool.query(
            "SELECT estado FROM unidades WHERE id = $1",
            [unidadId]
        );
        expect(unidad.rows[0].estado).toBe("fuera_servicio");

        const activa = await request(app)
            .get("/api/jornadas/activa")
            .set("Authorization", token(CHOFER));

        expect(activa.body.jornada).toBeNull();

    });


    test("una jornada finalizada no puede finalizarse otra vez (409)", async () => {

        const respuesta = await request(app)
            .post(`/api/jornadas/${jornadaId}/finalizar`)
            .set("Authorization", token(CHOFER));

        expect(respuesta.status).toBe(409);
        expect(respuesta.body.error).toMatch(/ya fue finalizada/i);

    });


    test("21. chofer sin unidad asignada no puede iniciar jornada (404)", async () => {

        const respuesta = await request(app)
            .post("/api/jornadas/iniciar")
            .set("Authorization", token(CHOFER_SIN_UNIDAD));

        expect(respuesta.status).toBe(404);
        expect(respuesta.body.error).toMatch(/unidad asignada/i);

    });


    test("un estudiante no puede usar los endpoints de jornadas (403)", async () => {

        await crearUsuario("estudiante-j", "estudiante");

        const respuesta = await request(app)
            .post("/api/jornadas/iniciar")
            .set("Authorization", token("estudiante-j"));

        expect(respuesta.status).toBe(403);

    });

});
