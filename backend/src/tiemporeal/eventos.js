// =========================================================
// EVENTOS DE TIEMPO REAL (Fase 3)
//
// Capa semantica sobre publicar(): cada funcion documenta el
// contrato del evento. Los servicios las invocan SOLO despues
// del COMMIT en PostgreSQL.
//
// Eventos aprobados:
//   salida:programada   salida:actualizada   salida:cancelada
//   viaje:iniciado      unidad:ubicacion     parada:alcanzada
//   viaje:en_destino    jornada:finalizada
//
// Evento adicional (documentado):
//   viaje:finalizado — sin el, los clientes seguirian
//   mostrando un viaje abierto que ya no existe hasta el
//   siguiente ciclo de polling; es el complemento simetrico
//   de viaje:iniciado y necesario para que la UI refleje el
//   cierre inmediatamente.
// =========================================================

const { publicar } = require("./socket");


// destino = { rutaId, unidadId, choferUid }

const emitirSalidaProgramada = (destino, recorrido) =>
    publicar("salida:programada", destino, {
        unidadId: destino.unidadId,
        rutaId: destino.rutaId,
        recorrido,
    });


const emitirSalidaActualizada = (destino, recorrido) =>
    publicar("salida:actualizada", destino, {
        unidadId: destino.unidadId,
        rutaId: destino.rutaId,
        recorrido,
    });


const emitirSalidaCancelada = (destino, recorrido) =>
    publicar("salida:cancelada", destino, {
        unidadId: destino.unidadId,
        rutaId: destino.rutaId,
        recorrido,
    });


const emitirViajeIniciado = (destino, recorrido) =>
    publicar("viaje:iniciado", destino, {
        unidadId: destino.unidadId,
        rutaId: destino.rutaId,
        recorrido,
    });


const emitirViajeFinalizado = (destino, recorrido) =>
    publicar("viaje:finalizado", destino, {
        unidadId: destino.unidadId,
        rutaId: destino.rutaId,
        recorrido,
    });


const emitirViajeEnDestino = (destino, datos) =>
    publicar("viaje:en_destino", destino, {
        unidadId: destino.unidadId,
        rutaId: destino.rutaId,
        ...datos,
    });


const emitirParadaAlcanzada = (destino, datos) =>
    publicar("parada:alcanzada", destino, {
        unidadId: destino.unidadId,
        rutaId: destino.rutaId,
        ...datos,
    });


const emitirUbicacionUnidad = (destino, datos) =>
    publicar("unidad:ubicacion", destino, {
        unidadId: destino.unidadId,
        rutaId: destino.rutaId,
        ...datos,
    });


const emitirJornadaFinalizada = (destino, datos) =>
    publicar("jornada:finalizada", destino, {
        unidadId: destino.unidadId,
        rutaId: destino.rutaId,
        ...datos,
    });


module.exports = {
    emitirSalidaProgramada,
    emitirSalidaActualizada,
    emitirSalidaCancelada,
    emitirViajeIniciado,
    emitirViajeFinalizado,
    emitirViajeEnDestino,
    emitirParadaAlcanzada,
    emitirUbicacionUnidad,
    emitirJornadaFinalizada,
};
