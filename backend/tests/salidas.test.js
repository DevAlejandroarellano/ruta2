// =========================================================
// PRUEBAS: SALIDAS PROGRAMADAS Y ESTADOS DEL VIAJE
// Casos: programar salida (hora absoluta), impedir duplicado,
// modificar, cancelar, hora del servidor, transicion oficial
// esperando_salida -> en_ruta, iniciar viaje, direccion
// ida/regreso, origen/destino desde BD, estados invalidos.
// =========================================================

const {
    request,
    app,
    pool,
    token,
    crearUsuario,
    crearUnidad,
    obtenerParadas,
    vencerSalida,
} = require("./helpers");


const CHOFER = "chofer-salidas";

let unidadId;
let paradas;
let primera;   // McDonald's Barrilito (orden 1)
let ultima;    // UPD (orden 11)


beforeAll(async () => {

    await crearUsuario(CHOFER, "chofer");
    unidadId = await crearUnidad("Unidad Salidas", CHOFER);

    paradas = await obtenerParadas();
    primera = paradas[0];
    ultima = paradas[paradas.length - 1];

    // La ruta seed tiene 11 paradas: McDonald's -> ... -> UPD
    expect(paradas.length).toBe(11);
    expect(primera.nombre).toMatch(/McDonalds/i);
    expect(ultima.nombre).toMatch(/Pedagogica/i);

});

afterAll(async () => {
    await pool.end();
});


describe("Salidas programadas", () => {

    test("6b. programar salida sin jornada activa es rechazado (409)", async () => {

        const respuesta = await request(app)
            .post("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({ minutos: 10, origenParadaId: undefined });

        expect(respuesta.status).toBe(409);
        expect(respuesta.body.error).toMatch(/jornada activa/i);

    });


    test("origen que no es extremo de la ruta es rechazado (400)", async () => {

        await request(app)
            .post("/api/jornadas/iniciar")
            .set("Authorization", token(CHOFER));

        const paradaIntermedia = paradas[4]; // Oxxo Nazas

        const respuesta = await request(app)
            .post("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({
                minutos: 10,
                origenParadaId: paradaIntermedia.id,
            });

        expect(respuesta.status).toBe(400);
        expect(respuesta.body.error).toMatch(/extremo/i);

    });


    test("primera salida sin origen explicito exige origenParadaId (400)", async () => {

        const respuesta = await request(app)
            .post("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({ minutos: 10 });

        expect(respuesta.status).toBe(400);
        expect(respuesta.body.error).toMatch(/origen/i);

    });


    test("6+7. programar salida guarda hora ABSOLUTA (TIMESTAMPTZ) y direccion ida", async () => {

        const antes = Date.now();

        const respuesta = await request(app)
            .post("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({
                minutos: 10,
                origenParadaId: primera.id,
            });

        expect(respuesta.status).toBe(201);

        // 2.6: la respuesta trae recorrido, hora, estado,
        // origen, destino y direccion
        expect(respuesta.body.estado).toBe("esperando_salida");
        expect(respuesta.body.direccion).toBe("ida");
        expect(respuesta.body.origen.id).toBe(primera.id);
        expect(respuesta.body.destino.id).toBe(ultima.id);
        expect(respuesta.body.horaServidor).toBeDefined();

        // Hora absoluta ~ ahora + 10 minutos (hora del servidor)
        const horaProgramada = Date.parse(
            respuesta.body.horaProgramadaSalida
        );

        const esperada = antes + 10 * 60 * 1000;

        expect(
            Math.abs(horaProgramada - esperada)
        ).toBeLessThan(15000);

    });


    test("5. no se permite programar una segunda salida (409)", async () => {

        const respuesta = await request(app)
            .post("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({
                minutos: 5,
                origenParadaId: primera.id,
            });

        expect(respuesta.status).toBe(409);

    });


    test("9. horaServidor esta presente en las respuestas relevantes", async () => {

        const salud = await request(app).get("/api/health");
        expect(salud.body.horaServidor).toBeDefined();

        const activa = await request(app)
            .get("/api/jornadas/activa")
            .set("Authorization", token(CHOFER));

        expect(activa.body.horaServidor).toBeDefined();

        const publica = await request(app)
            .get(`/api/gps/unidades/${unidadId}/ubicacion`);

        expect(publica.body.horaServidor).toBeDefined();

    });


    test("los estudiantes ven la salida programada en el endpoint publico", async () => {

        const respuesta = await request(app)
            .get(`/api/gps/unidades/${unidadId}/ubicacion`);

        expect(respuesta.status).toBe(200);
        expect(respuesta.body.viaje.estado).toBe("esperando_salida");
        expect(respuesta.body.viaje.direccion).toBe("ida");
        expect(respuesta.body.viaje.segundos_para_salida).toBeGreaterThan(0);
        expect(respuesta.body.viaje.hora_programada_salida).toBeDefined();

        // Compatibilidad legado: espera visible
        expect(respuesta.body.espera).not.toBeNull();

        // Seguridad: chofer_uid NO se expone
        expect(respuesta.body.unidad.chofer_uid).toBeUndefined();

    });


    test("8. cambiar salida actualiza la hora en el MISMO recorrido", async () => {

        const actual = await request(app)
            .get("/api/chofer/recorrido")
            .set("Authorization", token(CHOFER));

        const idOriginal = actual.body.recorrido.recorridoId;

        const respuesta = await request(app)
            .put("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({ minutos: 15 });

        expect(respuesta.status).toBe(200);
        expect(respuesta.body.recorridoId).toBe(idOriginal);

        const horaProgramada = Date.parse(
            respuesta.body.horaProgramadaSalida
        );

        expect(
            Math.abs(horaProgramada - (Date.now() + 15 * 60 * 1000))
        ).toBeLessThan(15000);

    });


    test("minutos invalidos son rechazados (400)", async () => {

        for (const minutos of [0, -5, 1.5, "abc", 999]) {

            const respuesta = await request(app)
                .put("/api/chofer/salida")
                .set("Authorization", token(CHOFER))
                .send({ minutos });

            expect(respuesta.status).toBe(400);

        }

    });


    test("8b. cancelar salida deja el viaje en 'cancelado' y no reaparece", async () => {

        const respuesta = await request(app)
            .delete("/api/chofer/salida")
            .set("Authorization", token(CHOFER));

        expect(respuesta.status).toBe(200);
        expect(respuesta.body.estado).toBe("cancelado");

        const recorrido = await request(app)
            .get("/api/chofer/recorrido")
            .set("Authorization", token(CHOFER));

        expect(recorrido.body.recorrido).toBeNull();

        // No se puede "iniciar" un viaje cancelado
        const salir = await request(app)
            .post("/api/chofer/salir")
            .set("Authorization", token(CHOFER));

        expect(salir.status).toBe(404);

    });


    test("12b. TRANSICION OFICIAL: al llegar la hora, el backend pasa a en_ruta", async () => {

        // Nueva salida de 2 minutos
        await request(app)
            .post("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({ minutos: 2, origenParadaId: primera.id });

        // El servidor "avanza el reloj": la hora programada vence
        await vencerSalida(unidadId);

        // Sin que el cliente declare nada, el estado oficial cambia
        const recorrido = await request(app)
            .get("/api/chofer/recorrido")
            .set("Authorization", token(CHOFER));

        expect(recorrido.body.recorrido.estado).toBe("en_ruta");
        expect(recorrido.body.recorrido.horaInicioReal).toBeDefined();

        // Y cambiar/cancelar la salida ya no es valido (409)
        const cambiar = await request(app)
            .put("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({ minutos: 10 });

        expect(cambiar.status).toBe(409);

    });


    test("18b. finalizar el viaje actual mantiene la jornada activa", async () => {

        const respuesta = await request(app)
            .post("/api/chofer/recorrido/finalizar")
            .set("Authorization", token(CHOFER));

        expect(respuesta.status).toBe(200);
        expect(respuesta.body.estado).toBe("finalizado");

        const activa = await request(app)
            .get("/api/jornadas/activa")
            .set("Authorization", token(CHOFER));

        expect(activa.body.jornada).not.toBeNull();

    });


    test("15. salida desde UPD crea un viaje de REGRESO (UPD -> McDonald's)", async () => {

        const respuesta = await request(app)
            .post("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({
                minutos: 5,
                origenParadaId: ultima.id,
            });

        expect(respuesta.status).toBe(201);
        expect(respuesta.body.direccion).toBe("regreso");
        expect(respuesta.body.origen.id).toBe(ultima.id);
        expect(respuesta.body.destino.id).toBe(primera.id);

    });


    test("10. iniciar viaje antes de la hora programada (POST /salir)", async () => {

        const respuesta = await request(app)
            .post("/api/chofer/salir")
            .set("Authorization", token(CHOFER));

        expect(respuesta.status).toBe(200);
        expect(respuesta.body.estado).toBe("en_ruta");
        expect(respuesta.body.horaInicioReal).toBeDefined();

        // Idempotente: segundo toque no falla
        const repetido = await request(app)
            .post("/api/chofer/salir")
            .set("Authorization", token(CHOFER));

        expect(repetido.status).toBe(200);
        expect(repetido.body.estado).toBe("en_ruta");

    });


    test("19. finalizar jornada con viaje en curso es rechazado (409)", async () => {

        const activa = await request(app)
            .get("/api/jornadas/activa")
            .set("Authorization", token(CHOFER));

        const respuesta = await request(app)
            .post(`/api/jornadas/${activa.body.jornada.jornadaId}/finalizar`)
            .set("Authorization", token(CHOFER));

        expect(respuesta.status).toBe(409);
        expect(respuesta.body.error).toMatch(/viaje en curso/i);

        // Limpieza: finalizar viaje y jornada
        await request(app)
            .post("/api/chofer/recorrido/finalizar")
            .set("Authorization", token(CHOFER));

        const cierre = await request(app)
            .post(`/api/jornadas/${activa.body.jornada.jornadaId}/finalizar`)
            .set("Authorization", token(CHOFER));

        expect(cierre.status).toBe(200);

    });

});
