// =========================================================
// PRUEBAS: RECUPERACION ANTE PARADAS NO CONFIRMADAS
// (correccion derivada de la prueba de campo 2026-08-09:
// la coordenada de Oxxo Colegio del Real quedo fuera del
// track real y el avance N+1 bloqueo el resto del viaje).
//
// Reglas de evidencia bajo prueba:
//   - ventana N+2..N+3 (jamas N+4)
//   - 3 pings CONSECUTIVOS dentro del radio de la candidata
//   - precision <= 50 m
//   - sin teleport entre pings de evidencia
//   - direccion respetada (ida ascendente / regreso descendente)
//   - intermedias reportadas como omitidas (no confirmadas)
//   - salto al destino dispara en_destino
//   - sin eventos/avances duplicados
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


const CHOFER = "chofer-salto";

let unidadId;
let paradas;   // indices 0..10 = orden 1..11


const enviarGps = (punto, extra = {}) =>
    request(app)
        .put("/api/gps/actualizar")
        .set("Authorization", token(CHOFER))
        .send({
            unidadId,
            latitud: Number(punto.latitud),
            longitud: Number(punto.longitud),
            precision: 8,
            ...extra,
        });


// Ancla directa en BD (acelera el escenario, como en gps.test.js)
const anclar = (paradaId) =>
    pool.query(
        `UPDATE unidades SET ultima_parada_id = $2 WHERE id = $1`,
        [unidadId, paradaId]
    );


// Punto lejos de TODAS las paradas: no avanza nada y rompe la
// consecutividad de cualquier conteo de salto pendiente.
const PUNTO_LEJANO = { latitud: 24.10, longitud: -104.50 };

const reiniciarConteo = async () => {
    const r = await enviarGps(PUNTO_LEJANO);
    expect(r.status).toBe(200);
    expect(r.body.seguimiento.parada_alcanzada).toBeNull();
};


beforeAll(async () => {

    await crearUsuario(CHOFER, "chofer");

    unidadId = await crearUnidad("Unidad Salto", CHOFER);

    paradas = await obtenerParadas();

    // Jornada + salida IDA desde McDonald's, ya vencida.
    await request(app)
        .post("/api/jornadas/iniciar")
        .set("Authorization", token(CHOFER));

    await request(app)
        .post("/api/chofer/salida")
        .set("Authorization", token(CHOFER))
        .send({ minutos: 2, origenParadaId: paradas[0].id });

    await vencerSalida(unidadId);

    // Primer ping en el origen: resuelve la transicion a en_ruta.
    const r = await enviarGps(paradas[0]);
    expect(r.body.recorrido.estado).toBe("en_ruta");

});

afterAll(async () => {
    await pool.end();
});


describe("Ventana N+2..N+3 con evidencia (ida)", () => {

    // Escenario de campo: ancla en Maquila Carhartt (orden 6),
    // la parada 7 nunca se detecta y el bus aparece sobre
    // Colegio Rex (orden 8 = N+2).

    test("3. un solo ping dentro de N+2 NO avanza", async () => {

        await anclar(paradas[5].id);

        const r = await enviarGps(paradas[7]);

        expect(r.status).toBe(200);
        expect(r.body.seguimiento.parada_alcanzada).toBeNull();

        // El ancla no se movio
        expect(r.body.unidad.ultima_parada_id).toBe(paradas[5].id);

    });


    test("4. dos pings dentro de N+2 tampoco avanzan", async () => {

        const r = await enviarGps(paradas[7]);

        expect(r.body.seguimiento.parada_alcanzada).toBeNull();
        expect(r.body.unidad.ultima_parada_id).toBe(paradas[5].id);

    });


    test("1. el TERCER ping consecutivo confirma N+2 y reporta la omitida", async () => {

        const r = await enviarGps(paradas[7]);

        expect(r.status).toBe(200);

        // Avanza a Colegio Rex (N+2)
        expect(r.body.seguimiento.parada_alcanzada.id)
            .toBe(paradas[7].id);
        expect(r.body.unidad.ultima_parada_id).toBe(paradas[7].id);

        // La intermedia queda NO CONFIRMADA (no "alcanzada")
        expect(
            r.body.seguimiento.paradas_omitidas.map((p) => p.id)
        ).toEqual([paradas[6].id]);

        expect(r.body.recorrido.paradas_no_confirmadas)
            .toContain(paradas[6].id);

        // La proxima parada continua la secuencia direccional
        expect(r.body.seguimiento.siguiente_parada.id)
            .toBe(paradas[8].id);

    });


    test("2. N+3 se confirma con 3 pings y reporta DOS omitidas", async () => {

        await anclar(paradas[1].id);
        await reiniciarConteo();

        await enviarGps(paradas[4]);
        await enviarGps(paradas[4]);
        const r = await enviarGps(paradas[4]);

        expect(r.body.seguimiento.parada_alcanzada.id)
            .toBe(paradas[4].id);

        expect(
            r.body.seguimiento.paradas_omitidas.map((p) => p.id)
        ).toEqual([paradas[2].id, paradas[3].id]);

    });


    test("7. N+4 esta FUERA de la ventana: nunca avanza", async () => {

        await anclar(paradas[1].id);
        await reiniciarConteo();

        for (let i = 0; i < 4; i++) {

            const r = await enviarGps(paradas[5]);   // N+4

            expect(r.body.seguimiento.parada_alcanzada).toBeNull();
            expect(r.body.unidad.ultima_parada_id)
                .toBe(paradas[1].id);

        }

    });


    test("5. precision > 50 m no cuenta como evidencia", async () => {

        await anclar(paradas[5].id);
        await reiniciarConteo();

        // Tres pings dentro del radio pero imprecisos: nada.
        for (let i = 0; i < 3; i++) {

            const r = await enviarGps(paradas[7], { precision: 80 });

            expect(r.body.seguimiento.parada_alcanzada).toBeNull();

        }

        // La evidencia buena empieza DESDE CERO.
        await enviarGps(paradas[7]);
        const dosBuenos = await enviarGps(paradas[7]);

        expect(dosBuenos.body.seguimiento.parada_alcanzada)
            .toBeNull();

        const tercero = await enviarGps(paradas[7]);

        expect(tercero.body.seguimiento.parada_alcanzada.id)
            .toBe(paradas[7].id);

    });


    test("6. un teleport entre pings de evidencia REINICIA el conteo", async () => {

        await anclar(paradas[5].id);
        await reiniciarConteo();

        // Dos puntos dentro del radio de Colegio Rex (orden 8)
        // pero a ~133 m entre si: cruzarlos en <1 s es una
        // velocidad imposible (teleport).
        const norte = {
            latitud: Number(paradas[7].latitud) + 0.0006,
            longitud: Number(paradas[7].longitud),
        };

        const sur = {
            latitud: Number(paradas[7].latitud) - 0.0006,
            longitud: Number(paradas[7].longitud),
        };

        await enviarGps(norte);              // conteo = 1
        await enviarGps(sur);                // teleport → conteo = 1
        const tercero = await enviarGps(sur); // conteo = 2

        // Sin la regla de teleport este tercer ping habria
        // confirmado el salto.
        expect(tercero.body.seguimiento.parada_alcanzada)
            .toBeNull();

        const cuarto = await enviarGps(sur);  // conteo = 3

        expect(cuarto.body.seguimiento.parada_alcanzada.id)
            .toBe(paradas[7].id);

    });

});


describe("Salto al destino y regreso", () => {

    test("8. un salto que aterriza en el DESTINO dispara en_destino", async () => {

        // Ancla en Colegio Rex (orden 8): UPD (orden 11) = N+3.
        await anclar(paradas[7].id);
        await reiniciarConteo();

        await enviarGps(paradas[10]);
        await enviarGps(paradas[10]);
        const r = await enviarGps(paradas[10]);

        expect(r.body.seguimiento.parada_alcanzada.id)
            .toBe(paradas[10].id);
        expect(r.body.recorrido.estado).toBe("en_destino");
        expect(r.body.seguimiento.llego_destino).toBe(true);
        expect(r.body.seguimiento.siguiente_parada).toBeNull();

        expect(
            r.body.seguimiento.paradas_omitidas.map((p) => p.id)
        ).toEqual([paradas[8].id, paradas[9].id]);

    });


    test("10. idempotencia: mas pings en el destino no re-emiten la llegada", async () => {

        const r = await enviarGps(paradas[10]);

        expect(r.status).toBe(200);
        expect(r.body.seguimiento.parada_alcanzada).toBeNull();
        expect(r.body.seguimiento.llego_destino).toBe(false);
        expect(r.body.recorrido.estado).toBe("en_destino");

    });


    test("9. REGRESO: el salto funciona en orden descendente", async () => {

        // Regreso UPD → McDonald's (el backend invierte solo).
        const salida = await request(app)
            .post("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({ minutos: 2 });

        expect(salida.status).toBe(201);
        expect(salida.body.direccion).toBe("regreso");

        await vencerSalida(unidadId);
        await anclar(paradas[10].id);

        // Bus sobre Oxxo Mezquital (orden 9 = N+2 descendente),
        // sin haber confirmado UTD (orden 10).
        await enviarGps(paradas[8]);
        await enviarGps(paradas[8]);
        const r = await enviarGps(paradas[8]);

        expect(r.body.recorrido.direccion).toBe("regreso");
        expect(r.body.seguimiento.parada_alcanzada.id)
            .toBe(paradas[8].id);

        // La omitida es UTD; y la lista pertenece SOLO al viaje
        // nuevo (las del viaje de ida no se arrastran).
        expect(
            r.body.seguimiento.paradas_omitidas.map((p) => p.id)
        ).toEqual([paradas[9].id]);

        expect(r.body.recorrido.paradas_no_confirmadas)
            .toEqual([paradas[9].id]);

        // Continua descendiendo: la proxima es Colegio Rex (8)
        expect(r.body.seguimiento.siguiente_parada.id)
            .toBe(paradas[7].id);

    });

});
