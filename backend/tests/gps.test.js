// =========================================================
// PRUEBAS: GPS REAL ASOCIADO AL VIAJE (Fases 2.11 y 2.12)
// Casos: actualizar GPS, GPS sin viaje, GPS no autorizado,
// avance de IDA, llegada a UPD (en_destino), regreso, avance
// inverso, llegada a McDonald's, historial con recorrido_id,
// velocidad y rumbo, sin comportamiento circular.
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


const CHOFER = "chofer-gps";
const INTRUSO = "chofer-intruso";

let unidadId;
let paradas;
let primera;
let ultima;


const enviarGps = (parada, extra = {}) =>
    request(app)
        .put("/api/gps/actualizar")
        .set("Authorization", token(CHOFER))
        .send({
            unidadId,
            latitud: Number(parada.latitud),
            longitud: Number(parada.longitud),
            precision: 8,
            ...extra,
        });


beforeAll(async () => {

    await crearUsuario(CHOFER, "chofer");
    await crearUsuario(INTRUSO, "chofer");
    await crearUsuario("estudiante-gps", "estudiante");

    unidadId = await crearUnidad("Unidad GPS", CHOFER);

    paradas = await obtenerParadas();
    primera = paradas[0];
    ultima = paradas[paradas.length - 1];

});

afterAll(async () => {
    await pool.end();
});


describe("GPS asociado al viaje", () => {

    test("12. GPS sin viaje abierto es rechazado (409 RECORRIDO_NO_ACTIVO)", async () => {

        await request(app)
            .post("/api/jornadas/iniciar")
            .set("Authorization", token(CHOFER));

        const respuesta = await enviarGps(primera);

        expect(respuesta.status).toBe(409);
        expect(respuesta.body.error).toMatch(/viaje abierto/i);

    });


    test("12c. un chofer NO puede enviar GPS de una unidad ajena (403)", async () => {

        const respuesta = await request(app)
            .put("/api/gps/actualizar")
            .set("Authorization", token(INTRUSO))
            .send({
                unidadId,
                latitud: 24.03,
                longitud: -104.64,
            });

        expect(respuesta.status).toBe(403);

    });


    test("12d. un estudiante no puede enviar GPS (403 por rol)", async () => {

        const respuesta = await request(app)
            .put("/api/gps/actualizar")
            .set("Authorization", token("estudiante-gps"))
            .send({
                unidadId,
                latitud: 24.03,
                longitud: -104.64,
            });

        expect(respuesta.status).toBe(403);

    });


    test("11. con viaje en_ruta el GPS se acepta y se asocia al recorrido", async () => {

        // Programar salida desde McDonald's y vencerla (IDA)
        await request(app)
            .post("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({ minutos: 2, origenParadaId: primera.id });

        await vencerSalida(unidadId);

        const respuesta = await enviarGps(primera, {
            velocidad: 18.5,
            rumbo: 145,
        });

        expect(respuesta.status).toBe(200);
        expect(respuesta.body.recorrido.estado).toBe("en_ruta");
        expect(respuesta.body.recorrido.direccion).toBe("ida");
        expect(respuesta.body.horaServidor).toBeDefined();

        // Sin chofer_uid en la respuesta
        expect(respuesta.body.unidad.chofer_uid).toBeUndefined();

        // 25. historial con recorrido_id, velocidad y rumbo
        const historial = await pool.query(
            `
            SELECT recorrido_id, velocidad_kmh, rumbo_grados
            FROM historial_gps
            WHERE unidad_id = $1
            ORDER BY id DESC
            LIMIT 1
            `,
            [unidadId]
        );

        expect(historial.rows[0].recorrido_id).toBe(
            respuesta.body.recorrido.id
        );
        expect(Number(historial.rows[0].velocidad_kmh)).toBeCloseTo(18.5);
        expect(Number(historial.rows[0].rumbo_grados)).toBe(145);

    });


    test("13. avance de IDA: las paradas se alcanzan en orden ascendente", async () => {

        // En el origen (McDonald's) ya esta anclado. Avanza a
        // Parque Nazas (orden 2) y Chedraui (orden 3).
        const llegadaParque = await enviarGps(paradas[1]);

        expect(llegadaParque.status).toBe(200);
        expect(
            llegadaParque.body.seguimiento.parada_alcanzada.id
        ).toBe(paradas[1].id);
        expect(
            llegadaParque.body.seguimiento.siguiente_parada.id
        ).toBe(paradas[2].id);

        const llegadaChedraui = await enviarGps(paradas[2]);

        expect(
            llegadaChedraui.body.seguimiento.parada_alcanzada.id
        ).toBe(paradas[2].id);

        // No se puede saltar: un punto lejos de la siguiente
        // parada esperada no avanza nada.
        const puntoIntermedio = await enviarGps({
            latitud: 24.018,
            longitud: -104.6455,
        });

        expect(
            puntoIntermedio.body.seguimiento.parada_alcanzada
        ).toBeNull();

    });


    test("14. llegada a UPD: el viaje pasa a en_destino (sin reinicio circular)", async () => {

        // Acelerar el viaje: dejar a la unidad en UTD (orden 10)
        await pool.query(
            `UPDATE unidades SET ultima_parada_id = $2 WHERE id = $1`,
            [unidadId, paradas[9].id]
        );

        const llegadaUpd = await enviarGps(ultima);

        expect(llegadaUpd.status).toBe(200);
        expect(llegadaUpd.body.recorrido.estado).toBe("en_destino");
        expect(llegadaUpd.body.seguimiento.llego_destino).toBe(true);

        // La ruta NO es circular: no hay siguiente parada
        expect(
            llegadaUpd.body.seguimiento.siguiente_parada
        ).toBeNull();
        expect(
            llegadaUpd.body.seguimiento.reinicia_recorrido
        ).toBe(false);

    });


    test("15. programar el regreso finaliza el viaje anterior y parte de UPD", async () => {

        const respuesta = await request(app)
            .post("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({ minutos: 2 });   // sin origen: usa el destino anterior (UPD)

        expect(respuesta.status).toBe(201);
        expect(respuesta.body.direccion).toBe("regreso");
        expect(respuesta.body.origen.id).toBe(ultima.id);
        expect(respuesta.body.destino.id).toBe(primera.id);

        // El viaje de ida quedo finalizado
        const anteriores = await pool.query(
            `
            SELECT estado, direccion, hora_llegada_destino
            FROM recorridos
            WHERE unidad_id = $1 AND direccion = 'ida'
            ORDER BY id DESC LIMIT 1
            `,
            [unidadId]
        );

        expect(anteriores.rows[0].estado).toBe("finalizado");
        expect(anteriores.rows[0].hora_llegada_destino).not.toBeNull();

    });


    test("16. avance INVERSO en el regreso: UPD -> UTD -> Oxxo Mezquital", async () => {

        await vencerSalida(unidadId);

        // Anclado en UPD (orden 11); la siguiente es UTD (orden 10)
        const llegadaUtd = await enviarGps(paradas[9]);

        expect(llegadaUtd.status).toBe(200);
        expect(llegadaUtd.body.recorrido.direccion).toBe("regreso");
        expect(
            llegadaUtd.body.seguimiento.parada_alcanzada.id
        ).toBe(paradas[9].id);
        expect(
            llegadaUtd.body.seguimiento.siguiente_parada.id
        ).toBe(paradas[8].id);   // Oxxo Mezquital (orden 9)

        const llegadaMezquital = await enviarGps(paradas[8]);

        expect(
            llegadaMezquital.body.seguimiento.parada_alcanzada.id
        ).toBe(paradas[8].id);

    });


    test("17. llegada a McDonald's: fin del regreso (en_destino)", async () => {

        // Dejar a la unidad en Parque Nazas (orden 2)
        await pool.query(
            `UPDATE unidades SET ultima_parada_id = $2 WHERE id = $1`,
            [unidadId, paradas[1].id]
        );

        const llegada = await enviarGps(primera);

        expect(llegada.body.recorrido.estado).toBe("en_destino");
        expect(llegada.body.seguimiento.llego_destino).toBe(true);
        expect(llegada.body.seguimiento.siguiente_parada).toBeNull();

    });


    test("la estimacion publica respeta la direccion y no es circular", async () => {

        const respuesta = await request(app)
            .get(`/api/unidades/${unidadId}/estimacion`);

        expect(respuesta.status).toBe(200);
        expect(respuesta.body.llego_destino).toBe(true);
        expect(respuesta.body.siguiente_parada).toBeNull();
        expect(respuesta.body.reinicia_recorrido).toBe(false);

    });


    test("18. finalizar recorrido y GPS posterior rechazado (estados invalidos)", async () => {

        const fin = await request(app)
            .post("/api/chofer/recorrido/finalizar")
            .set("Authorization", token(CHOFER));

        expect(fin.status).toBe(200);
        expect(fin.body.estado).toBe("finalizado");

        // 19. GPS sin viaje abierto vuelve a ser 409
        const gps = await enviarGps(primera);

        expect(gps.status).toBe(409);

        // Limpieza: cerrar jornada
        const activa = await request(app)
            .get("/api/jornadas/activa")
            .set("Authorization", token(CHOFER));

        await request(app)
            .post(`/api/jornadas/${activa.body.jornada.jornadaId}/finalizar`)
            .set("Authorization", token(CHOFER));

    });


    test("coordenadas invalidas son rechazadas (400)", async () => {

        const respuesta = await request(app)
            .put("/api/gps/actualizar")
            .set("Authorization", token(CHOFER))
            .send({
                unidadId,
                latitud: 999,
                longitud: -104.64,
            });

        expect(respuesta.status).toBe(400);

    });

});
