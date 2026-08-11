// =========================================================
// PRUEBAS: TIEMPO REAL (Fase 3, Socket.IO)
//
// Servidor HTTP real (puerto efimero) con Express + Socket.IO,
// clientes socket.io-client y acciones disparadas por REST.
// Verifica: autenticacion del handshake, rooms publicas y
// privadas, los eventos aprobados y la regla de emision
// post-COMMIT (el dato del evento ya esta persistido en BD).
// =========================================================

const http = require("http");

const Cliente = require("socket.io-client");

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

const {
    iniciarSocket,
    detenerSocket,
} = require("../src/tiemporeal/socket");


const CHOFER = "chofer-socket";

let servidor;
let urlBase;
let unidadId;
let paradas;
let primera;
let ultima;

const clientes = [];


// Cliente Socket.IO de prueba
const conectar = (auth = {}) => {

    const socket = Cliente(urlBase, {
        transports: ["websocket"],
        auth,
        reconnection: false,
    });

    clientes.push(socket);

    return socket;

};


// Espera un evento con timeout
const esperarEvento = (socket, evento, ms = 8000) =>
    new Promise((resolver, rechazar) => {

        const temporizador = setTimeout(
            () => rechazar(
                new Error(`Timeout esperando "${evento}"`)
            ),
            ms
        );

        socket.once(evento, (payload) => {
            clearTimeout(temporizador);
            resolver(payload);
        });

    });


const esperarConexion = (socket) =>
    new Promise((resolver, rechazar) => {
        socket.once("connect", resolver);
        socket.once("connect_error", rechazar);
    });


const suscribirRuta = (socket, rutaId) =>
    new Promise((resolver) => {
        socket.emit("suscribir:ruta", { rutaId }, resolver);
    });


beforeAll(async () => {

    await crearUsuario(CHOFER, "chofer");
    unidadId = await crearUnidad("Unidad Socket", CHOFER);

    paradas = await obtenerParadas();
    primera = paradas[0];
    ultima = paradas[paradas.length - 1];

    servidor = http.createServer(app);
    iniciarSocket(servidor);

    await new Promise((resolver) =>
        servidor.listen(0, resolver)
    );

    urlBase = `http://localhost:${servidor.address().port}`;

});


afterAll(async () => {

    for (const cliente of clientes) {
        cliente.close();
    }

    await detenerSocket();

    await new Promise((resolver) =>
        servidor.close(resolver)
    );

    await pool.end();

});


describe("Autenticacion del socket", () => {

    test("token invalido es rechazado en el handshake", async () => {

        const socket = conectar({ token: "token-falso" });

        await expect(
            esperarConexion(socket)
        ).rejects.toBeTruthy();

    });


    test("conexion anonima permitida (solo rooms publicas)", async () => {

        const socket = conectar();

        await esperarConexion(socket);

        expect(socket.connected).toBe(true);

        socket.close();

    });


    test("suscripcion con rutaId invalido es rechazada", async () => {

        const socket = conectar();

        await esperarConexion(socket);

        const respuesta = await new Promise((resolver) =>
            socket.emit(
                "suscribir:ruta",
                { rutaId: "x; DROP TABLE" },
                resolver
            )
        );

        expect(respuesta.ok).toBe(false);

        socket.close();

    });

});


describe("Eventos de tiempo real (emitidos tras COMMIT)", () => {

    let estudiante;   // socket anonimo suscrito a ruta:1
    let choferSocket; // socket autenticado (room privada chofer:<uid>)

    beforeAll(async () => {

        estudiante = conectar();
        await esperarConexion(estudiante);
        const ack = await suscribirRuta(estudiante, 1);
        expect(ack.ok).toBe(true);
        expect(ack.horaServidor).toBeDefined();

        choferSocket = conectar({ token: `uid:${CHOFER}` });
        await esperarConexion(choferSocket);

    });


    test("salida:programada llega a la ruta y al chofer; el dato ya esta en BD", async () => {

        await request(app)
            .post("/api/jornadas/iniciar")
            .set("Authorization", token(CHOFER));

        const eventoEstudiante = esperarEvento(
            estudiante,
            "salida:programada"
        );

        // El chofer NO se suscribio a la ruta: recibe por su
        // room privada chofer:<uid>
        const eventoChofer = esperarEvento(
            choferSocket,
            "salida:programada"
        );

        await request(app)
            .post("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({ minutos: 10, origenParadaId: primera.id });

        const recibido = await eventoEstudiante;
        await eventoChofer;

        expect(recibido.unidadId).toBe(unidadId);
        expect(recibido.rutaId).toBe(1);
        expect(recibido.recorrido.estado).toBe("esperando_salida");
        expect(recibido.recorrido.direccion).toBe("ida");
        expect(recibido.recorrido.horaProgramadaSalida).toBeDefined();
        expect(recibido.horaServidor).toBeDefined();

        // REGLA CRITICA: al recibir el evento, el dato YA esta
        // confirmado en PostgreSQL.
        const enBd = await pool.query(
            `SELECT estado FROM recorridos WHERE id = $1`,
            [recibido.recorrido.recorridoId]
        );

        expect(enBd.rows[0].estado).toBe("esperando_salida");

    });


    test("salida:actualizada al cambiar los minutos", async () => {

        const evento = esperarEvento(
            estudiante,
            "salida:actualizada"
        );

        await request(app)
            .put("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({ minutos: 15 });

        const recibido = await evento;

        expect(recibido.recorrido.minutos).toBe(15);

    });


    test("salida:cancelada al cancelar", async () => {

        const evento = esperarEvento(
            estudiante,
            "salida:cancelada"
        );

        await request(app)
            .delete("/api/chofer/salida")
            .set("Authorization", token(CHOFER));

        const recibido = await evento;

        expect(recibido.recorrido.estado).toBe("cancelado");

    });


    test("viaje:iniciado cuando la hora programada vence (transicion del backend)", async () => {

        const eventoSalida = esperarEvento(
            estudiante,
            "salida:programada"
        );

        await request(app)
            .post("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({ minutos: 5, origenParadaId: primera.id });

        await eventoSalida;

        const evento = esperarEvento(estudiante, "viaje:iniciado");

        await vencerSalida(unidadId);

        // Cualquier lectura oficial resuelve la transicion
        await request(app)
            .get("/api/chofer/recorrido")
            .set("Authorization", token(CHOFER));

        const recibido = await evento;

        expect(recibido.recorrido.estado).toBe("en_ruta");

        // Confirmado en BD antes de emitirse
        const enBd = await pool.query(
            `SELECT estado FROM recorridos WHERE id = $1`,
            [recibido.recorrido.recorridoId]
        );

        expect(enBd.rows[0].estado).toBe("en_ruta");

    });


    test("unidad:ubicacion y parada:alcanzada con el ping GPS", async () => {

        const eventoUbicacion = esperarEvento(
            estudiante,
            "unidad:ubicacion"
        );

        const eventoParada = esperarEvento(
            estudiante,
            "parada:alcanzada"
        );

        // El bus llega a Parque Nazas (orden 2)
        await request(app)
            .put("/api/gps/actualizar")
            .set("Authorization", token(CHOFER))
            .send({
                unidadId,
                latitud: Number(paradas[1].latitud),
                longitud: Number(paradas[1].longitud),
                precision: 5,
                velocidad: 22,
            });

        const ubicacion = await eventoUbicacion;
        const parada = await eventoParada;

        expect(Number(ubicacion.latitud)).toBeCloseTo(
            Number(paradas[1].latitud), 5
        );
        expect(ubicacion.estado_recorrido).toBe("en_ruta");
        expect(ubicacion.direccion).toBe("ida");

        expect(parada.parada.id).toBe(paradas[1].id);
        expect(parada.siguiente_parada.id).toBe(paradas[2].id);

    });


    test("viaje:en_destino al llegar a UPD", async () => {

        // Acelerar: dejar la unidad en UTD (orden 10)
        await pool.query(
            `UPDATE unidades SET ultima_parada_id = $2 WHERE id = $1`,
            [unidadId, paradas[9].id]
        );

        const evento = esperarEvento(
            estudiante,
            "viaje:en_destino"
        );

        await request(app)
            .put("/api/gps/actualizar")
            .set("Authorization", token(CHOFER))
            .send({
                unidadId,
                latitud: Number(ultima.latitud),
                longitud: Number(ultima.longitud),
            });

        const recibido = await evento;

        expect(recibido.destino.id).toBe(ultima.id);
        expect(recibido.direccion).toBe("ida");

    });


    test("viaje:finalizado al cerrar el viaje", async () => {

        const evento = esperarEvento(
            estudiante,
            "viaje:finalizado"
        );

        await request(app)
            .post("/api/chofer/recorrido/finalizar")
            .set("Authorization", token(CHOFER));

        const recibido = await evento;

        expect(recibido.recorrido.estado).toBe("finalizado");

    });


    test("jornada:finalizada al terminar la jornada", async () => {

        const activa = await request(app)
            .get("/api/jornadas/activa")
            .set("Authorization", token(CHOFER));

        const evento = esperarEvento(
            estudiante,
            "jornada:finalizada"
        );

        await request(app)
            .post(
                `/api/jornadas/${activa.body.jornada.jornadaId}/finalizar`
            )
            .set("Authorization", token(CHOFER));

        const recibido = await evento;

        expect(recibido.jornadaId).toBe(
            activa.body.jornada.jornadaId
        );
        expect(recibido.unidadId).toBe(unidadId);

    });


    test("un socket desuscrito de la ruta deja de recibir eventos", async () => {

        estudiante.emit("desuscribir:ruta", { rutaId: 1 });

        // Nueva actividad del chofer
        await request(app)
            .post("/api/jornadas/iniciar")
            .set("Authorization", token(CHOFER));

        let recibido = false;

        estudiante.once("salida:programada", () => {
            recibido = true;
        });

        await request(app)
            .post("/api/chofer/salida")
            .set("Authorization", token(CHOFER))
            .send({ minutos: 5, origenParadaId: primera.id });

        // Pequena espera: el evento NO debe llegar
        await new Promise((resolver) =>
            setTimeout(resolver, 500)
        );

        expect(recibido).toBe(false);

        // Limpieza: cancelar salida y cerrar jornada
        await request(app)
            .delete("/api/chofer/salida")
            .set("Authorization", token(CHOFER));

        const activa = await request(app)
            .get("/api/jornadas/activa")
            .set("Authorization", token(CHOFER));

        await request(app)
            .post(
                `/api/jornadas/${activa.body.jornada.jornadaId}/finalizar`
            )
            .set("Authorization", token(CHOFER));

    });

});
