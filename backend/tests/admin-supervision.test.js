// =========================================================
// PRUEBAS: SUPERVISION ADMIN (Fase 6)
// GET /api/admin/jornadas y GET /api/admin/recorridos
// (solo lectura; agregados como excepcion documentada porque
// el panel web no podia mostrarlos con el contrato anterior)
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


const ADMIN = "admin-supervision";
const CHOFER = "chofer-supervision";

let unidadId;
let paradas;


beforeAll(async () => {

    await crearUsuario(ADMIN, "admin");
    await crearUsuario(CHOFER, "chofer");
    await crearUsuario("estudiante-sup", "estudiante");

    unidadId = await crearUnidad("Unidad Supervision", CHOFER);
    paradas = await obtenerParadas();

    // Generar datos reales: jornada + salida programada
    await request(app)
        .post("/api/jornadas/iniciar")
        .set("Authorization", token(CHOFER));

    await request(app)
        .post("/api/chofer/salida")
        .set("Authorization", token(CHOFER))
        .send({ minutos: 10, origenParadaId: paradas[0].id });

});

afterAll(async () => {
    await pool.end();
});


describe("Supervision de jornadas y recorridos", () => {

    test("un estudiante NO puede listar jornadas (403)", async () => {

        const respuesta = await request(app)
            .get("/api/admin/jornadas")
            .set("Authorization", token("estudiante-sup"));

        expect(respuesta.status).toBe(403);

    });


    test("el admin lista jornadas con chofer, unidad y conteo de recorridos", async () => {

        const respuesta = await request(app)
            .get("/api/admin/jornadas?estado=activa")
            .set("Authorization", token(ADMIN));

        expect(respuesta.status).toBe(200);

        const jornada = respuesta.body.find(
            (j) => j.unidad_id === unidadId
        );

        expect(jornada).toBeDefined();
        expect(jornada.estado).toBe("activa");
        expect(jornada.unidad_nombre).toBe("Unidad Supervision");
        expect(jornada.chofer_nombre).toBeDefined();
        expect(jornada.total_recorridos).toBe(1);

        // No se filtra el uid crudo como campo principal de UI
        expect(jornada.chofer_correo).toBeDefined();

    });


    test("filtro de estado invalido es rechazado (400)", async () => {

        const respuesta = await request(app)
            .get("/api/admin/jornadas?estado=zombi")
            .set("Authorization", token(ADMIN));

        expect(respuesta.status).toBe(400);

    });


    test("el admin lista recorridos con direccion, origen/destino y horas", async () => {

        const respuesta = await request(app)
            .get(`/api/admin/recorridos?unidadId=${unidadId}`)
            .set("Authorization", token(ADMIN));

        expect(respuesta.status).toBe(200);
        expect(respuesta.body.length).toBe(1);

        const recorrido = respuesta.body[0];

        expect(recorrido.estado).toBe("esperando_salida");
        expect(recorrido.direccion).toBe("ida");
        expect(recorrido.origen_nombre).toMatch(/McDonalds/i);
        expect(recorrido.destino_nombre).toMatch(/Pedagogica/i);
        expect(recorrido.hora_programada_salida).toBeDefined();
        expect(recorrido.unidad_nombre).toBe("Unidad Supervision");

    });


    test("limpieza: cancelar salida y finalizar jornada", async () => {

        await request(app)
            .delete("/api/chofer/salida")
            .set("Authorization", token(CHOFER));

        const activa = await request(app)
            .get("/api/jornadas/activa")
            .set("Authorization", token(CHOFER));

        const cierre = await request(app)
            .post(`/api/jornadas/${activa.body.jornada.jornadaId}/finalizar`)
            .set("Authorization", token(CHOFER));

        expect(cierre.status).toBe(200);

        // El recorrido cancelado aparece en la supervision
        const recorridos = await request(app)
            .get(`/api/admin/recorridos?unidadId=${unidadId}`)
            .set("Authorization", token(ADMIN));

        expect(recorridos.body[0].estado).toBe("cancelado");

    });

});
