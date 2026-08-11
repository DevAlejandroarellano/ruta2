// =========================================================
// APLICACION EXPRESS (sin servidor HTTP)
//
// Este modulo crea y configura la aplicacion y la exporta
// para que pueda ser:
//   - arrancada por src/app.js (npm run dev)
//   - importada por las pruebas (supertest)
//   - envuelta en un http.Server (Socket.IO en Fase 3)
// =========================================================

const express = require("express");
const cors = require("cors");

require("dotenv").config();


// =========================================================
// ROUTERS
// =========================================================

const rutasRouter = require("./rutas/rutas.rutas");
const paradasRouter = require("./rutas/paradas.rutas");
const unidadesRouter = require("./rutas/unidades.rutas");
const gpsRouter = require("./rutas/gps.rutas");
const usuariosRouter = require("./rutas/usuarios.rutas");
const choferRouter = require("./rutas/chofer.rutas");
const adminRouter = require("./rutas/admin.rutas");
const jornadasRouter = require("./rutas/jornadas.rutas");


const app = express();


// =========================================================
// CORS
//
// Sin CORS_ORIGENES definida (desarrollo): se permite todo,
// como hasta ahora, para no romper Metro/Vite en LAN.
//
// Con CORS_ORIGENES definida (produccion): lista blanca
// separada por comas, p.ej.
//   CORS_ORIGENES=https://rutadurango.mx,https://admin.rutadurango.mx
//
// Las peticiones sin encabezado Origin (apps moviles, curl,
// servidor a servidor) siempre se permiten: CORS solo aplica
// a navegadores.
// =========================================================

const origenesPermitidos = (process.env.CORS_ORIGENES || "")
    .split(",")
    .map((origen) => origen.trim())
    .filter(Boolean);


const opcionesCors =
    origenesPermitidos.length === 0
        ? {}
        : {
            origin: (origen, callback) => {
                if (!origen || origenesPermitidos.includes(origen)) {
                    return callback(null, true);
                }
                return callback(
                    new Error("Origen no permitido por CORS")
                );
            },
        };


app.use(cors(opcionesCors));

app.use(express.json({ limit: "100kb" }));


// =========================================================
// HEALTH CHECK
// =========================================================

app.get("/api/health", (req, res) => {
    res.json({
        estado: "activo",
        servicio: "Ruta Durango Backend API",
        fecha: new Date(),
        horaServidor: new Date().toISOString(),
    });
});


app.get("/", (req, res) => {
    res.send("Ruta Durango Backend API");
});


// =========================================================
// REGISTRO DE ENDPOINTS
// =========================================================

app.use("/api/rutas", rutasRouter);
app.use("/api/paradas", paradasRouter);
app.use("/api/unidades", unidadesRouter);
app.use("/api/gps", gpsRouter);
app.use("/api/usuarios", usuariosRouter);

// App movil chofer
app.use("/api/chofer", choferRouter);

// Jornadas del chofer
app.use("/api/jornadas", jornadasRouter);

// Panel de administracion
app.use("/api/admin", adminRouter);


// =========================================================
// RUTA NO ENCONTRADA
// =========================================================

app.use((req, res) => {
    res.status(404).json({
        error: "Endpoint no encontrado",
        mensaje: "Endpoint no encontrado",
        ruta: req.originalUrl,
    });
});


// =========================================================
// MANEJO GLOBAL DE ERRORES
// =========================================================

app.use((error, req, res, next) => {

    // Rechazo de CORS: 403 con mensaje claro, no un 500.
    if (
        error &&
        error.message === "Origen no permitido por CORS"
    ) {
        return res.status(403).json({
            error: "Origen no permitido",
            mensaje: "Origen no permitido",
        });
    }

    console.error("Error interno:", error);

    res.status(500).json({
        error: "Error interno del servidor",
        mensaje: "Error interno del servidor",
    });

});


module.exports = app;
