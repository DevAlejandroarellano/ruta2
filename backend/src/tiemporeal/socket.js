// =========================================================
// TIEMPO REAL — SOCKET.IO (Fase 3)
//
// Un solo servidor HTTP:
//
//   http.Server
//     ├── Express (REST, sin cambios)
//     └── Socket.IO (este modulo)
//
// Reglas:
//   - Los eventos se emiten SIEMPRE despues de que la
//     operacion fue confirmada (COMMIT) en PostgreSQL.
//     Este modulo solo publica; nunca escribe en BD.
//   - Rooms publicas (ruta:<id>, unidad:<id>): informacion
//     que ya es publica via REST. Cualquier cliente puede
//     suscribirse (con o sin token).
//   - Room privada (chofer:<uid>): SOLO se une desde el
//     servidor con la identidad verificada del token.
//     Nunca a peticion del cliente.
//   - No se confia en IDs enviados por el cliente: solo se
//     usan para nombrar rooms publicas, validados como
//     enteros positivos.
// =========================================================

const { Server } = require("socket.io");

const {
    firebaseAuth,
} = require("../configuracion/firebaseAdmin");

const usuariosServicio = require("./../servicios/usuarios.servicio");

const { horaServidor } = require("../utilidades/tiempo");


let io = null;


// =========================================================
// VALIDAR ID NUMERICO DE ROOM
// =========================================================

const idValido = (valor) => {

    const id = Number(valor);

    return Number.isInteger(id) && id > 0
        ? id
        : null;

};


// =========================================================
// INICIAR SOCKET.IO SOBRE EL SERVIDOR HTTP EXISTENTE
// =========================================================

const iniciarSocket = (servidorHttp) => {

    const origenesPermitidos =
        (process.env.CORS_ORIGENES || "")
            .split(",")
            .map((origen) => origen.trim())
            .filter(Boolean);

    io = new Server(servidorHttp, {
        cors: {
            origin:
                origenesPermitidos.length === 0
                    ? true
                    : origenesPermitidos,
        },
    });


    // =====================================================
    // AUTENTICACION DEL HANDSHAKE
    //
    // - Con token: se verifica con Firebase Admin y se
    //   resuelve el usuario del sistema (rol). Token
    //   invalido = conexion rechazada.
    // - Sin token: conexion anonima permitida SOLO para
    //   rooms publicas (misma informacion que el REST
    //   publico). Los canales privados exigen identidad.
    // =====================================================

    io.use(async (socket, siguiente) => {

        const token = socket.handshake.auth?.token;

        if (!token) {
            socket.data.usuario = null;
            return siguiente();
        }

        try {

            const decodificado =
                await firebaseAuth.verifyIdToken(token);

            const usuario =
                await usuariosServicio.obtenerOCrearUsuario(
                    decodificado
                );

            socket.data.usuario = {
                uid: decodificado.uid,
                rol: usuario.rol_usuario,
            };

            return siguiente();

        } catch (error) {

            return siguiente(
                new Error("Token invalido o expirado")
            );

        }

    });


    // =====================================================
    // CONEXION Y SUSCRIPCIONES
    // =====================================================

    io.on("connection", (socket) => {

        const usuario = socket.data.usuario;

        // Room privada del chofer: SOLO desde la identidad
        // verificada del token (nunca por peticion del cliente).
        if (
            usuario &&
            (usuario.rol === "chofer" || usuario.rol === "admin")
        ) {
            socket.join(`chofer:${usuario.uid}`);
        }


        // Suscripciones publicas por ruta
        socket.on("suscribir:ruta", (datos, confirmar) => {

            const rutaId = idValido(datos?.rutaId);

            if (!rutaId) {
                if (typeof confirmar === "function") {
                    confirmar({ ok: false, error: "rutaId invalido" });
                }
                return;
            }

            socket.join(`ruta:${rutaId}`);

            if (typeof confirmar === "function") {
                confirmar({ ok: true, horaServidor: horaServidor() });
            }

        });


        socket.on("desuscribir:ruta", (datos) => {

            const rutaId = idValido(datos?.rutaId);

            if (rutaId) {
                socket.leave(`ruta:${rutaId}`);
            }

        });


        // Suscripciones publicas por unidad
        socket.on("suscribir:unidad", (datos, confirmar) => {

            const unidadId = idValido(datos?.unidadId);

            if (!unidadId) {
                if (typeof confirmar === "function") {
                    confirmar({ ok: false, error: "unidadId invalido" });
                }
                return;
            }

            socket.join(`unidad:${unidadId}`);

            if (typeof confirmar === "function") {
                confirmar({ ok: true, horaServidor: horaServidor() });
            }

        });


        socket.on("desuscribir:unidad", (datos) => {

            const unidadId = idValido(datos?.unidadId);

            if (unidadId) {
                socket.leave(`unidad:${unidadId}`);
            }

        });

    });


    return io;

};


// =========================================================
// PUBLICAR UN EVENTO
//
// Entrega a la union de rooms (Socket.IO deduplica: un
// cliente suscrito a varias recibe UNA sola copia).
// Si Socket.IO no esta iniciado (p.ej. pruebas REST puras),
// no hace nada: el tiempo real es una capa adicional, el
// REST sigue siendo autonomo.
// =========================================================

const publicar = (evento, { rutaId, unidadId, choferUid }, payload) => {

    if (!io) {
        return;
    }

    let emisor = null;

    if (rutaId) {
        emisor = io.to(`ruta:${rutaId}`);
    }

    if (unidadId) {
        emisor = (emisor || io).to(`unidad:${unidadId}`);
    }

    if (choferUid) {
        emisor = (emisor || io).to(`chofer:${choferUid}`);
    }

    if (!emisor) {
        return;
    }

    emisor.emit(evento, {
        ...payload,
        horaServidor: horaServidor(),
    });

};


// =========================================================
// DETENER (para pruebas)
// =========================================================

const detenerSocket = async () => {

    if (io) {
        await io.close();
        io = null;
    }

};


module.exports = {
    iniciarSocket,
    publicar,
    detenerSocket,
};
