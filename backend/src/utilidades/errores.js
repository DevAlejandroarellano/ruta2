// =========================================================
// ERROR DE APLICACION
//
// Error de dominio con codigo HTTP asociado, para que los
// controladores respondan con el estado correcto en lugar
// de un 400/500 generico.
// =========================================================

class ErrorApp extends Error {

    constructor(
        mensaje,
        codigoHttp = 400,
        codigo = null
    ) {
        super(mensaje);
        this.name = "ErrorApp";
        this.codigoHttp = codigoHttp;
        this.codigo = codigo;
    }

}


// =========================================================
// RESPONDER UN ERROR DESDE UN CONTROLADOR
//
// Formato normalizado: { error: "..." }
// Se incluye tambien "mensaje" por compatibilidad con los
// clientes actuales que leen ese campo.
// =========================================================

const responderError = (
    res,
    error,
    contexto = ""
) => {

    const codigoHttp =
        error instanceof ErrorApp
            ? error.codigoHttp
            : 500;

    if (codigoHttp >= 500) {
        console.error(
            `Error interno${contexto ? ` (${contexto})` : ""}:`,
            error
        );
    }

    const mensaje =
        codigoHttp >= 500 && !(error instanceof ErrorApp)
            ? "Error interno del servidor"
            : error.message;

    return res.status(codigoHttp).json({
        error: mensaje,
        mensaje,
        // Tambien en errores: mantiene el offset de reloj de los
        // clientes aunque la operacion haya fallado (hallazgo I20).
        horaServidor: new Date().toISOString(),
        ...(error instanceof ErrorApp && error.codigo
            ? { codigo: error.codigo }
            : {}),
    });

};


module.exports = {
    ErrorApp,
    responderError,
};
