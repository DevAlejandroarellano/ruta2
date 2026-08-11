// =========================================================
// HORA DEL SERVIDOR
//
// Fuente unica de la hora oficial del sistema. Los clientes
// calculan su offset como:
//
//   offset = horaServidor - horaLocalDelDispositivo
//
// y todos los cronometros usan la hora corregida, de modo
// que chofer y estudiante vean el mismo tiempo restante.
// =========================================================

const horaServidor = () => new Date().toISOString();


// Agrega horaServidor a cualquier payload de respuesta.
const conHoraServidor = (payload = {}) => ({
    ...payload,
    horaServidor: horaServidor(),
});


module.exports = {
    horaServidor,
    conHoraServidor,
};
