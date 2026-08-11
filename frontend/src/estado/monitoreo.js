// frontend/src/estado/monitoreo.js
//
// NUCLEO PURO del panel de supervision (sin React, sin red),
// espejo de la logica ya validada en la app estudiante:
//
//   - construir el estado de cada unidad desde REST
//   - aplicar eventos Socket.IO de forma IDEMPOTENTE
//   - estado visible + obsolescencia (honestidad de datos)
//   - direccion ida/regreso SIN logica circular
//   - resumen del dashboard
//   - estrategia de polling (socket principal, REST fallback)
//
// Nada se inventa: todo dato viene del backend.


// Ubicacion mas vieja que esto NO se presenta como tiempo real.
export const UMBRAL_OBSOLETO_SEGUNDOS = 120;

export const DURACION_AVISO_CANCELADA_MS = 5 * 60 * 1000;


// Etiquetas de estado (texto + color; el icono lo pone la UI).
// Las primeras 6 son estados VISIBLES de unidad; finalizado y
// cancelado aparecen solo en el historial de recorridos.
export const ESTADOS_UI = {
  esperando_salida: { texto: "ESPERANDO SALIDA", color: "#d98a12" },
  en_ruta: { texto: "EN RUTA", color: "#1f9d57" },
  en_destino: { texto: "LLEGÓ A DESTINO", color: "#1f9d57" },
  salida_cancelada: { texto: "SALIDA CANCELADA", color: "#d1382c" },
  sin_salida: { texto: "SIN SALIDA", color: "#5b6b80" },
  sin_informacion: { texto: "SIN INFORMACIÓN", color: "#94a3b8" },
  finalizado: { texto: "FINALIZADO", color: "#5b6b80" },
  cancelado: { texto: "CANCELADO", color: "#d1382c" },
};

// Estados que aplican al filtro de unidades en vivo.
export const ESTADOS_FILTRO_UNIDAD = [
  "esperando_salida",
  "en_ruta",
  "en_destino",
  "salida_cancelada",
  "sin_salida",
  "sin_informacion",
];


// Tipos de incidente definidos por el backend.
export const INCIDENTES = {
  averia: "Avería mecánica",
  trafico: "Tráfico pesado",
  bloqueo: "Bloqueo / desvío",
  otro: "Incidente",
};


// =========================================================
// NORMALIZAR VIAJE (REST usa snake_case; socket camelCase)
// =========================================================

export function normalizarViaje(crudo) {
  if (!crudo) { return null; }

  return {
    recorridoId: crudo.recorridoId ?? crudo.recorrido_id ?? null,
    estado: crudo.estado ?? null,
    direccion: crudo.direccion ?? null,
    origen: crudo.origen ?? null,
    destino: crudo.destino ?? null,
    horaProgramadaSalida:
      crudo.horaProgramadaSalida ?? crudo.hora_programada_salida ?? null,
    horaInicioReal:
      crudo.horaInicioReal ?? crudo.hora_inicio_real ?? null,
    horaLlegadaDestino:
      crudo.horaLlegadaDestino ?? crudo.hora_llegada_destino ?? null,
  };
}


// =========================================================
// UNIDAD DESDE REST (hidratacion / fallback)
// =========================================================

export function unidadDesdeRest(unidadBase, ubic, est, ahoraMs) {
  const uni = (ubic && ubic.unidad) || unidadBase;

  const lat = Number(uni.latitud);
  const lng = Number(uni.longitud);

  const segundosDesde =
    ubic?.conexion?.segundos_desde_actualizacion ?? null;

  return {
    id: unidadBase.id,
    nombre: uni.nombre ?? ("Unidad " + unidadBase.id),
    rutaId: unidadBase.ruta_id ?? ubic?.ruta?.id ?? null,
    rutaNombre: ubic?.ruta?.nombre ?? est?.ruta?.nombre ?? "Ruta",
    rutaColor: ubic?.ruta?.color ?? est?.ruta?.color ?? null,
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
    estadoUnidad: uni.estado ?? null,
    enLinea: ubic?.conexion?.en_linea ?? false,
    ultimaInfoMs:
      segundosDesde !== null ? ahoraMs - segundosDesde * 1000 : null,
    viaje: normalizarViaje(ubic?.viaje ?? null),
    ultimaParadaId: uni.ultima_parada_id ?? null,
    incidente: ubic?.incidente ?? null,
    siguienteParada: est?.siguiente_parada?.nombre ?? null,
    siguienteId: est?.siguiente_parada?.id ?? null,
    distancia: est?.distancia_metros ?? null,

    // Velocidad y rumbo REALES del ultimo ping (si el backend
    // los difunde por socket); REST no los expone → null.
    velocidadKmh: null,
    rumboGrados: null,

    salidaCanceladaMs: null,
  };
}


// =========================================================
// APLICAR EVENTO SOCKET.IO (IDEMPOTENTE)
// =========================================================

export function aplicarEvento(unidades, nombre, datos, ahoraMs) {
  const unidadId = datos?.unidadId;
  if (!unidadId) { return unidades; }

  return unidades.map((u) => {
    if (u.id !== unidadId) { return u; }

    switch (nombre) {

      case "salida:programada":
      case "salida:actualizada":
        return {
          ...u,
          viaje: normalizarViaje(datos.recorrido),
          salidaCanceladaMs: null,
          ultimaInfoMs: ahoraMs,
        };

      case "salida:cancelada":
        return {
          ...u,
          viaje: null,
          salidaCanceladaMs: ahoraMs,
          ultimaInfoMs: ahoraMs,
        };

      case "viaje:iniciado":
        return {
          ...u,
          viaje: normalizarViaje(datos.recorrido) ?? u.viaje,
          salidaCanceladaMs: null,
          ultimaInfoMs: ahoraMs,
        };

      case "unidad:ubicacion": {
        const lat = Number(datos.latitud);
        const lng = Number(datos.longitud);

        return {
          ...u,
          lat: Number.isFinite(lat) ? lat : u.lat,
          lng: Number.isFinite(lng) ? lng : u.lng,
          enLinea: datos.fuente_gps === "real",
          ultimaInfoMs: ahoraMs,
          ultimaParadaId: datos.ultima_parada_id ?? u.ultimaParadaId,
          siguienteParada: datos.siguiente_parada?.nombre ?? null,
          siguienteId: datos.siguiente_parada?.id ?? null,

          // Solo si el backend los difunde; si no, quedan null
          // y la UI dice "No disponible" (nada se inventa).
          velocidadKmh: datos.velocidad_kmh ?? u.velocidadKmh,
          rumboGrados: datos.rumbo_grados ?? u.rumboGrados,

          viaje: u.viaje
            ? {
              ...u.viaje,
              estado: datos.estado_recorrido ?? u.viaje.estado,
              direccion: datos.direccion ?? u.viaje.direccion,
            }
            : u.viaje,
        };
      }

      case "parada:alcanzada":
        return {
          ...u,
          ultimaParadaId: datos.parada?.id ?? u.ultimaParadaId,
          siguienteParada: datos.siguiente_parada?.nombre ?? null,
          siguienteId: datos.siguiente_parada?.id ?? null,
          ultimaInfoMs: ahoraMs,
        };

      case "viaje:en_destino":
        return {
          ...u,
          viaje: u.viaje ? { ...u.viaje, estado: "en_destino" } : u.viaje,
          ultimaParadaId: datos.destino?.id ?? u.ultimaParadaId,
          siguienteParada: null,
          siguienteId: null,
          ultimaInfoMs: ahoraMs,
        };

      case "viaje:finalizado":
        return {
          ...u,
          viaje: null,
          siguienteParada: null,
          siguienteId: null,
          ultimaInfoMs: ahoraMs,
        };

      case "jornada:finalizada":
        return {
          ...u,
          viaje: null,
          estadoUnidad: "fuera_servicio",
          enLinea: false,
          siguienteParada: null,
          siguienteId: null,
          ultimaInfoMs: ahoraMs,
        };

      default:
        return u;
    }
  });
}


// =========================================================
// ESTADO VISIBLE + OBSOLESCENCIA
// =========================================================

export function estadoVisibleUnidad(unidad, ahoraMs) {
  const segundosDesde =
    unidad.ultimaInfoMs != null
      ? Math.max(0, Math.round((ahoraMs - unidad.ultimaInfoMs) / 1000))
      : null;

  const obsoleta =
    segundosDesde === null || segundosDesde > UMBRAL_OBSOLETO_SEGUNDOS;

  const estadoViaje = unidad.viaje?.estado ?? null;

  let clave;

  if (
    !unidad.viaje &&
    unidad.salidaCanceladaMs &&
    ahoraMs - unidad.salidaCanceladaMs < DURACION_AVISO_CANCELADA_MS
  ) {
    clave = "salida_cancelada";
  } else if (estadoViaje === "esperando_salida") {
    clave = "esperando_salida";
  } else if (estadoViaje === "en_ruta") {
    clave = "en_ruta";
  } else if (estadoViaje === "en_destino") {
    clave = "en_destino";
  } else if (unidad.estadoUnidad === "en_servicio") {
    clave = "sin_salida";
  } else {
    clave = "sin_informacion";
  }

  return { clave, obsoleta, segundosDesde };
}


// =========================================================
// DIRECCION (sin circuito) Y PARADAS
// =========================================================

export function paradasEnOrdenDeViaje(paradas, direccion) {
  return direccion === "regreso" ? [...paradas].reverse() : paradas;
}


export function paradasAlcanzadas(paradas, viaje, ultimaParadaId) {
  const alcanzadas = new Set();
  if (!viaje || !ultimaParadaId) { return alcanzadas; }

  const ordenPorId = new Map(paradas.map((p) => [p.id, p.orden]));
  const ordenUltima = ordenPorId.get(ultimaParadaId);
  const ordenOrigen = viaje.origen ? ordenPorId.get(viaje.origen.id) : null;

  if (ordenUltima === undefined) { return alcanzadas; }

  for (const p of paradas) {
    const dentro =
      viaje.direccion === "regreso"
        ? p.orden >= ordenUltima &&
          (ordenOrigen == null || p.orden <= ordenOrigen)
        : p.orden <= ordenUltima &&
          (ordenOrigen == null || p.orden >= ordenOrigen);

    if (dentro) { alcanzadas.add(p.id); }
  }

  return alcanzadas;
}


// =========================================================
// RESUMEN DEL DASHBOARD
// =========================================================

export function resumenDashboard(unidades, ahoraMs) {
  const resumen = {
    total: unidades.length,
    enServicio: 0,
    enRuta: 0,
    esperandoSalida: 0,
    enDestino: 0,
    fueraServicio: 0,
    incidentes: 0,
    gpsEnVivo: 0,
  };

  for (const u of unidades) {
    const visible = estadoVisibleUnidad(u, ahoraMs);

    if (u.estadoUnidad === "en_servicio") { resumen.enServicio++; }
    else { resumen.fueraServicio++; }

    if (visible.clave === "en_ruta") { resumen.enRuta++; }
    if (visible.clave === "esperando_salida") { resumen.esperandoSalida++; }
    if (visible.clave === "en_destino") { resumen.enDestino++; }
    if (u.incidente) { resumen.incidentes++; }
    if (u.enLinea && !visible.obsoleta) { resumen.gpsEnVivo++; }
  }

  return resumen;
}


// =========================================================
// FILTRO DE UNIDADES (tabla)
// =========================================================

export function filtrarUnidades(unidades, filtros, ahoraMs) {
  const { rutaId, estado, soloEnVivo, soloIncidentes } = filtros || {};

  return unidades.filter((u) => {
    if (rutaId && u.rutaId !== rutaId) { return false; }

    const visible = estadoVisibleUnidad(u, ahoraMs);

    if (estado && visible.clave !== estado) { return false; }
    if (soloEnVivo && (!u.enLinea || visible.obsoleta)) { return false; }
    if (soloIncidentes && !u.incidente) { return false; }

    return true;
  });
}


// =========================================================
// FORMATO (sin inventar datos)
// =========================================================

export function formatearVelocidad(kmh) {
  return Number.isFinite(Number(kmh)) && kmh !== null
    ? Math.round(Number(kmh)) + " km/h"
    : "No disponible";
}

export function formatearRumbo(grados) {
  return Number.isFinite(Number(grados)) && grados !== null
    ? Math.round(Number(grados)) + "°"
    : "No disponible";
}

export function formatearHace(seg) {
  if (seg == null) { return "—"; }
  if (seg < 60) { return "hace " + Math.round(seg) + " s"; }
  const min = Math.floor(seg / 60);
  if (min < 60) { return "hace " + min + " min"; }
  return "hace " + Math.floor(min / 60) + " h";
}


// =========================================================
// ESTRATEGIA DE POLLING (socket principal, REST fallback)
//   pestana oculta → sin polling
//   socket OK      → 30 s (red de seguridad)
//   socket caido   → 10 s (fallback temporal)
// =========================================================

export function intervaloPolling(socketConectado, pestanaVisible) {
  if (!pestanaVisible) { return null; }
  return socketConectado ? 30000 : 10000;
}
