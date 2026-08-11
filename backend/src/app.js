// =========================================================
// ARRANQUE DEL SERVIDOR
//
// Un SOLO servidor HTTP con dos capas:
//
//   http.Server
//     ├── Express   (REST)         -> ./aplicacion
//     └── Socket.IO (tiempo real)  -> ./tiemporeal/socket
//
// La aplicacion Express vive en ./aplicacion (importable y
// testeable). Este archivo solo arranca: servidor, Socket.IO,
// simulador opcional y apagado controlado.
// =========================================================

const http = require("http");

const app = require("./aplicacion");

const {
    iniciarSocket,
} = require("./tiemporeal/socket");

const {
    iniciarSimuladorGPS,
} = require("./simulador/simulador.gps");


const PUERTO = process.env.PORT || 3000;


// =========================================================
// ERRORES NO CAPTURADOS A NIVEL DE PROCESO
//
// Objetivo: que un error aislado no tire el servidor durante
// la operacion, dejando SIEMPRE un registro claro. Esto NO
// oculta errores: se loguean completos para diagnostico.
//
// NOTA DOCUMENTADA: tras un 'uncaughtException' el estado del
// proceso puede ser invalido; la practica recomendada en
// produccion es registrar y hacer process.exit(1) bajo un
// supervisor (pm2/systemd) que reinicie. Aqui no hay
// supervisor (npm run dev), por lo que se mantiene el proceso
// vivo por decision operativa para la prueba de campo.
// =========================================================

process.on("unhandledRejection", (razon) => {
    console.error("PROMESA RECHAZADA SIN CAPTURAR:", razon);
});

process.on("uncaughtException", (error) => {
    console.error("EXCEPCION NO CAPTURADA:", error);
});


// =========================================================
// SIMULADOR GPS (solo desarrollo, ACTIVAR_SIMULADOR_GPS=true)
// =========================================================

const activarSimuladorGps =
    process.env.ACTIVAR_SIMULADOR_GPS === "true";

if (activarSimuladorGps) {

    iniciarSimuladorGPS();

} else {

    console.log(
        "Simulador GPS desactivado. El sistema espera ubicacion real del chofer."
    );

}


// =========================================================
// INICIO DEL SERVIDOR (HTTP unico: Express + Socket.IO)
// =========================================================

const servidor = http.createServer(app);

iniciarSocket(servidor);

servidor.listen(PUERTO, () => {
    console.log("=================================");
    console.log("🚍 Ruta Durango Backend API");
    console.log(`🚀 Servidor activo en puerto ${PUERTO}`);
    console.log("📡 GPS Real habilitado");
    console.log("📱 Modulo Chofer habilitado");
    console.log("🗓️  Modulo Jornadas habilitado");
    console.log("⚡ Tiempo real (Socket.IO) habilitado");
    console.log("=================================");
});


// =========================================================
// APAGADO CONTROLADO
// =========================================================

process.on("SIGINT", () => {

    console.log("\nCerrando servidor...");

    servidor.close(() => {
        console.log("Servidor detenido correctamente");
        process.exit(0);
    });

});
