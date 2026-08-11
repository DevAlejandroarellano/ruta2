// src/estado/viaje.estado.js
//
// NUCLEO PURO del estado del estudiante (sin React, sin red).
// Aqui vive la logica de negocio de la UI para poder probarla
// con jest de forma aislada:
//
//   - aplicar la respuesta REST (hidratacion inicial / fallback)
//   - aplicar eventos Socket.IO (idempotentes)
//   - derivar el estado visible (esperando / en ruta / llego /
//     cancelada / sin salida / sin informacion)
//   - detectar ubicacion obsoleta (honestidad de datos)
//   - reconstruir paradas alcanzadas segun la DIRECCION
//   - decidir el intervalo de polling (socket = principal,
//     REST = fallback)
//
// REGLA: nada se inventa. Todo dato viene del backend; si algo
// no esta disponible se muestra como no disponible.


// Umbral para considerar la ubicacion OBSOLETA en la UI
// (el backend ya marca "en linea" con 60 s; aqui, pasados
// 120 s sin datos, se deja de presentar como tiempo real).
export const UMBRAL_OBSOLETO_SEGUNDOS = 120;

// Ubicacion "EN VIVO" solo si es muy reciente.
export const UMBRAL_EN_VIVO_SEGUNDOS = 30;


// Nivel de frescura del GPS para la UI (texto + icono, nunca
// solo color):
//   en_vivo       🟢 GPS EN VIVO (≤30 s)
//   reciente      🟡 UBICACION RECIENTE (≤120 s)
//   sin_ubicacion 🔴 UBICACION NO DISPONIBLE
export function nivelGps(segundosDesde){

  if(
    segundosDesde === null ||
    segundosDesde === undefined ||
    segundosDesde > UMBRAL_OBSOLETO_SEGUNDOS
  ){
    return "sin_ubicacion";
  }

  if(segundosDesde <= UMBRAL_EN_VIVO_SEGUNDOS){
    return "en_vivo";
  }

  return "reciente";

}

// Cuanto tiempo se muestra "Salida cancelada" antes de volver
// al estado neutro (si no llega nada nuevo).
export const DURACION_AVISO_CANCELADA_MS = 5 * 60 * 1000;


// =========================================================
// VALIDACION DE COORDENADAS DEL MARCADOR
//
// Solo se dibuja el autobus con una coordenada REAL:
//   - numeros finitos (rechaza null/undefined/NaN/Infinity
//     y strings sin convertir)
//   - dentro de rango geografico
//   - nunca (0,0): es el sintoma clasico de un dato ausente
//     convertido a numero (hallazgo C8), jamas una posicion
//     real de la flota.
// latitude = latitud y longitude = longitud, sin transformar.
// =========================================================

export function coordenadaValida(lat, lng){

  if(typeof lat !== "number" || typeof lng !== "number"){
    return false;
  }

  if(!Number.isFinite(lat) || !Number.isFinite(lng)){
    return false;
  }

  if(Math.abs(lat) > 90 || Math.abs(lng) > 180){
    return false;
  }

  if(lat === 0 && lng === 0){
    return false;
  }

  return true;

}


// =========================================================
// NORMALIZAR EL VIAJE (dos formas posibles del backend)
//
//   REST /gps/unidades/:id/ubicacion → viaje:
//     { recorrido_id, estado, direccion, origen{id,nombre},
//       destino{id,nombre}, hora_programada_salida, ... }
//
//   Socket salida:*/viaje:* → recorrido:
//     { recorridoId, estado, direccion, origen{id,nombre},
//       destino{id,nombre}, horaProgramadaSalida, ... }
// =========================================================

export function normalizarViaje(crudo){

  if(!crudo){ return null; }

  return {
    recorridoId: crudo.recorridoId ?? crudo.recorrido_id ?? null,
    estado: crudo.estado ?? null,
    direccion: crudo.direccion ?? null,
    origen: crudo.origen ?? null,
    destino: crudo.destino ?? null,
    horaProgramadaSalida:
      crudo.horaProgramadaSalida ??
      crudo.hora_programada_salida ??
      null,
    horaInicioReal:
      crudo.horaInicioReal ??
      crudo.hora_inicio_real ??
      null,
    horaLlegadaDestino:
      crudo.horaLlegadaDestino ??
      crudo.hora_llegada_destino ??
      null,
  };

}


// =========================================================
// CONSTRUIR EL CAMION DESDE REST (hidratacion / fallback)
// =========================================================

export function camionDesdeRest(unidadBase, ubic, est, ahoraMs){

  const uni = (ubic && ubic.unidad) || unidadBase;

  // Hallazgo C8: Number(null) === 0 pasaba el filtro isFinite y
  // una unidad sin GPS historico aparecia en (0,0). Las
  // coordenadas invalidas quedan en null (PAR completo: nunca
  // se mezcla una latitud nueva con una longitud vieja): el
  // camion SE CONSERVA (hero, cuenta regresiva) y el mapa
  // simplemente no dibuja su marcador.
  const lat =
    uni.latitud == null ? null : Number(uni.latitud);

  const lng =
    uni.longitud == null ? null : Number(uni.longitud);

  const parValido =
    lat !== null && lng !== null && coordenadaValida(lat, lng);

  const segundosDesde =
    ubic?.conexion?.segundos_desde_actualizacion ?? null;

  return {
    id: unidadBase.id,
    nombre: uni.nombre ?? ("Unidad " + unidadBase.id),
    ruta_id: unidadBase.ruta_id,
    color: ubic?.ruta?.color ?? est?.ruta?.color ?? null,
    nombreRuta: ubic?.ruta?.nombre ?? est?.ruta?.nombre ?? "Ruta",
    lat: parValido ? lat : null,
    lng: parValido ? lng : null,
    estadoUnidad: uni.estado ?? null,
    enLinea: ubic?.conexion?.en_linea ?? false,

    // Momento (reloj local) de la ultima informacion recibida:
    // permite calcular "hace X" incluso entre eventos.
    ultimaInfoMs:
      segundosDesde !== null
        ? ahoraMs - segundosDesde * 1000
        : null,

    viaje: normalizarViaje(ubic?.viaje ?? null),

    ultimaParadaId: uni.ultima_parada_id ?? null,

    // Paradas del viaje actual que el backend salto SIN
    // confirmar (ventana N+2..N+3): se pintan "~", nunca "✓".
    noConfirmadasIds:
      ubic?.viaje?.paradas_no_confirmadas ?? [],

    espera: ubic?.espera ?? null,
    incidente: ubic?.incidente ?? null,

    siguienteParada: est?.siguiente_parada?.nombre ?? null,
    siguienteId: est?.siguiente_parada?.id ?? null,
    distancia: est?.distancia_metros ?? null,
    minutos: est?.tiempo_estimado_minutos ?? null,

    salidaCanceladaMs: null,
  };

}


// =========================================================
// APLICAR UN EVENTO SOCKET.IO (IDEMPOTENTE)
//
// Devuelve la lista nueva de camiones. Recibir el mismo evento
// dos veces produce el mismo resultado (se reemplazan campos,
// no se acumulan).
// =========================================================

export function aplicarEvento(camiones, nombre, datos, ahoraMs){

  const unidadId = datos?.unidadId;

  if(!unidadId){ return camiones; }

  return camiones.map((c) => {

    if(c.id !== unidadId){ return c; }

    switch(nombre){

      case "salida:programada":
      case "salida:actualizada":
        return {
          ...c,
          viaje: normalizarViaje(datos.recorrido),
          salidaCanceladaMs: null,
          espera: null,
          // Viaje nuevo/reprogramado: sin saltos acumulados.
          noConfirmadasIds: [],
          ultimaInfoMs: ahoraMs,
        };

      case "salida:cancelada":
        return {
          ...c,
          viaje: null,
          espera: null,
          noConfirmadasIds: [],
          salidaCanceladaMs: ahoraMs,
          ultimaInfoMs: ahoraMs,
        };

      case "viaje:iniciado":
        return {
          ...c,
          viaje: normalizarViaje(datos.recorrido) ?? c.viaje,
          salidaCanceladaMs: null,
          espera: null,
          ultimaInfoMs: ahoraMs,
        };

      case "unidad:ubicacion": {

        const lat = Number(datos.latitud);
        const lng = Number(datos.longitud);

        // Solo se adopta el PAR completo si es una coordenada
        // real; si no, se conserva la ultima posicion valida
        // (el marcador no desaparece ni se va a 0,0).
        const parValido = coordenadaValida(lat, lng);

        return {
          ...c,
          lat: parValido ? lat : c.lat,
          lng: parValido ? lng : c.lng,
          enLinea: datos.fuente_gps === "real",
          ultimaInfoMs: ahoraMs,
          ultimaParadaId:
            datos.ultima_parada_id ?? c.ultimaParadaId,
          siguienteParada:
            datos.siguiente_parada?.nombre ?? null,
          siguienteId:
            datos.siguiente_parada?.id ?? null,
          // Hallazgo I17: no conservar distancia/ETA de una
          // parada anterior junto a un nombre nuevo.
          distancia: null,
          minutos: null,
          viaje: c.viaje
            ? {
              ...c.viaje,
              estado: datos.estado_recorrido ?? c.viaje.estado,
              direccion: datos.direccion ?? c.viaje.direccion,
            }
            : c.viaje,
        };

      }

      case "parada:alcanzada":
        return {
          ...c,
          ultimaParadaId: datos.parada?.id ?? c.ultimaParadaId,
          siguienteParada: datos.siguiente_parada?.nombre ?? null,
          siguienteId: datos.siguiente_parada?.id ?? null,
          // Saltos del backend: las intermedias sin evidencia
          // quedan NO CONFIRMADAS (idempotente: es un Set).
          noConfirmadasIds: [
            ...new Set([
              ...(c.noConfirmadasIds ?? []),
              ...(datos.omitidas ?? []).map((p) => p.id),
            ]),
          ],
          // Hallazgo I17: la distancia/ETA eran de la parada
          // ANTERIOR; se anulan (la UI las oculta) hasta que el
          // REST traiga las nuevas. Nada se inventa.
          distancia: null,
          minutos: null,
          ultimaInfoMs: ahoraMs,
        };

      case "viaje:en_destino":
        return {
          ...c,
          viaje: c.viaje
            ? { ...c.viaje, estado: "en_destino" }
            : c.viaje,
          ultimaParadaId: datos.destino?.id ?? c.ultimaParadaId,
          siguienteParada: null,
          siguienteId: null,
          ultimaInfoMs: ahoraMs,
        };

      case "viaje:finalizado":
        return {
          ...c,
          viaje: null,
          siguienteParada: null,
          siguienteId: null,
          noConfirmadasIds: [],
          ultimaInfoMs: ahoraMs,
        };

      case "jornada:finalizada":
        return {
          ...c,
          viaje: null,
          espera: null,
          estadoUnidad: "fuera_servicio",
          enLinea: false,
          siguienteParada: null,
          siguienteId: null,
          noConfirmadasIds: [],
          ultimaInfoMs: ahoraMs,
        };

      default:
        return c;

    }

  });

}


// =========================================================
// ESTADO VISIBLE DE UNA UNIDAD
//
// Estados definidos:
//   esperando_salida · en_ruta · en_destino · salida_cancelada
//   sin_salida · sin_informacion
// mas la marca "obsoleta" (ubicacion vieja) que NUNCA finge
// tiempo real.
// =========================================================

export function estadoVisibleUnidad(camion, ahoraMs){

  const segundosDesde =
    camion.ultimaInfoMs !== null && camion.ultimaInfoMs !== undefined
      ? Math.max(0, Math.round((ahoraMs - camion.ultimaInfoMs) / 1000))
      : null;

  const obsoleta =
    segundosDesde === null ||
    segundosDesde > UMBRAL_OBSOLETO_SEGUNDOS;

  const estadoViaje = camion.viaje?.estado ?? null;

  let clave;

  if(
    !camion.viaje &&
    camion.salidaCanceladaMs &&
    ahoraMs - camion.salidaCanceladaMs < DURACION_AVISO_CANCELADA_MS
  ){
    clave = "salida_cancelada";
  }else if(estadoViaje === "esperando_salida"){
    clave = "esperando_salida";
  }else if(estadoViaje === "en_ruta"){
    clave = "en_ruta";
  }else if(estadoViaje === "en_destino"){
    clave = "en_destino";
  }else if(camion.estadoUnidad === "en_servicio"){
    clave = "sin_salida";
  }else{
    clave = "sin_informacion";
  }

  return { clave, obsoleta, segundosDesde };

}


// =========================================================
// PARADAS ALCANZADAS (reconstruccion direccional, por ORDEN)
//
//   ida:     alcanzada si origen.orden <= p.orden <= ultima.orden
//   regreso: alcanzada si ultima.orden <= p.orden <= origen.orden
//
// La direccion la determina el BACKEND; aqui solo se proyecta.
// =========================================================

export function paradasAlcanzadas(paradas, viaje, ultimaParadaId){

  const alcanzadas = new Set();

  if(!viaje || !ultimaParadaId){ return alcanzadas; }

  const ordenPorId = new Map(paradas.map((p) => [p.id, p.orden]));

  const ordenUltima = ordenPorId.get(ultimaParadaId);
  const ordenOrigen = viaje.origen
    ? ordenPorId.get(viaje.origen.id)
    : null;

  if(ordenUltima === undefined){ return alcanzadas; }

  for(const p of paradas){

    const dentro =
      viaje.direccion === "regreso"
        ? p.orden >= ordenUltima &&
          (ordenOrigen == null || p.orden <= ordenOrigen)
        : p.orden <= ordenUltima &&
          (ordenOrigen == null || p.orden >= ordenOrigen);

    if(dentro){ alcanzadas.add(p.id); }

  }

  return alcanzadas;

}


// Paradas en el ORDEN del viaje (para pintar la linea de la
// direccion actual). No es logica de negocio: es presentacion
// del orden que ya definio el backend con "direccion".
export function paradasEnOrdenDeViaje(paradas, direccion){

  return direccion === "regreso"
    ? [...paradas].reverse()
    : paradas;

}


// =========================================================
// ESTRATEGIA DE POLLING (documentada)
//
//   - app en background         → sin polling (null)
//   - socket conectado          → 30 s (red de seguridad ligera:
//     ETA/estimaciones y autocorreccion ante eventos perdidos)
//   - socket desconectado       → 10 s (fallback temporal)
//
// Socket.IO es SIEMPRE el mecanismo principal; el polling no se
// elimina hasta validar tiempo real en campo (Fase 7).
// =========================================================

export function intervaloPolling(socketConectado, enPrimerPlano){

  if(!enPrimerPlano){ return null; }

  return socketConectado ? 30000 : 10000;

}
