// =========================================================
// PRUEBAS: CORS (Fase 2.17)
//
// aplicacion.js lee CORS_ORIGENES al cargarse, por eso esta
// suite fija la variable ANTES de requerir la app (los modulos
// de jest estan aislados por archivo).
// =========================================================

process.env.CORS_ORIGENES =
    "https://permitido.test";

const request = require("supertest");

const app = require("../src/aplicacion");

const pool = require("../src/basedatos/conexion");


afterAll(async () => {
    await pool.end();
});


describe("CORS con lista blanca", () => {

    test("23a. origen permitido recibe el encabezado CORS", async () => {

        const respuesta = await request(app)
            .get("/api/health")
            .set("Origin", "https://permitido.test");

        expect(respuesta.status).toBe(200);
        expect(
            respuesta.headers["access-control-allow-origin"]
        ).toBe("https://permitido.test");

    });


    test("23b. origen NO permitido es rechazado (403)", async () => {

        const respuesta = await request(app)
            .get("/api/health")
            .set("Origin", "https://malicioso.test");

        expect(respuesta.status).toBe(403);

    });


    test("23c. peticiones sin Origin (apps moviles) siempre pasan", async () => {

        const respuesta = await request(app)
            .get("/api/health");

        expect(respuesta.status).toBe(200);

    });

});
