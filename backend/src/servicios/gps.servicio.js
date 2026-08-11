const pool = require("../basedatos/conexion");

const {
    calcularDistanciaMetros,
} = require("../utilidades/calcularDistancia");

const {
    obtenerRecorridoAbierto,
    resolverTransicionSalida,
    resolverSalidasVencidasUnidad,
    formatearRecorrido,
} = require("./chofer.servicio");

const { horaServidor } = require("../utilidades/tiempo");

const eventos = require("../tiemporeal/eventos");


// =========================================================
// CONFIGURACION DEL SEGUIMIENTO GPS
// =========================================================

// 75 m: con pings cada 4-8 s un autobus a 40-60 km/h recorre
// 45-130 m entre muestras; 30 m hacia muy probable "saltarse"
// el circulo de llegada y clavar el avance. Las dos paradas
// mas cercanas entre si (UTD-UPD) distan ~215 m, por lo que
// 75 m no genera ambiguedad.
const RADIO_LLEGADA_METROS = 75;

const TIEMPO_UNIDAD_EN_LINEA_SEGUNDOS = 60;


// ---------------------------------------------------------
// Recuperacion ante paradas NO CONFIRMADAS (prueba de campo
// 2026-08-09: una coordenada de parada quedo ~127 m fuera del
// track real y el avance N+1 se bloqueo el resto del viaje).
//
// Ademas de la siguiente parada (N+1, un solo ping, sin
// cambios), se evalua la ventana N+2..N+VENTANA_SALTO_PARADAS.
// Avanzar por salto exige TODA esta evidencia:
//   - PINGS_CONFIRMACION_SALTO pings consecutivos dentro del
//     radio de la MISMA parada candidata
//   - precision reportada <= PRECISION_MAXIMA_SALTO_METROS
//   - sin teleport entre los pings de evidencia (velocidad
//     implicita <= VELOCIDAD_MAXIMA_SALTO_KMH)
// Las intermedias NO se marcan alcanzadas: quedan como "no
// confirmadas" (`omitidas` en el evento parada:alcanzada).
// ---------------------------------------------------------

const VENTANA_SALTO_PARADAS = 3;

const PINGS_CONFIRMACION_SALTO = 3;

const PRECISION_MAXIMA_SALTO_METROS = 50;

const VELOCIDAD_MAXIMA_SALTO_KMH = 120;


// Evidencia transitoria EN MEMORIA por unidad. El estado
// canonico sigue siendo unidades.ultima_parada_id: reiniciar
// el proceso solo reinicia el conteo (nunca salta en falso).
const candidatosSalto = new Map();

// Paradas no confirmadas acumuladas por recorrido (para que
// los clientes las pinten "~" tambien al hidratar por REST).
const noConfirmadasPorRecorrido = new Map();


const registrarNoConfirmadas = (recorridoId, paradasOmitidas) => {

    const ids = new Set(
        noConfirmadasPorRecorrido.get(recorridoId) || []
    );

    paradasOmitidas.forEach((parada) => ids.add(parada.id));

    noConfirmadasPorRecorrido.set(recorridoId, [...ids]);

    // Cota de memoria: descartar el registro mas viejo.
    if (noConfirmadasPorRecorrido.size > 100) {
        noConfirmadasPorRecorrido.delete(
            noConfirmadasPorRecorrido.keys().next().value
        );
    }

};


// Evalua la ventana N+2..N+K para el ping actual. Devuelve
// { parada, indice, omitidas } SOLO cuando la evidencia esta
// completa; en cualquier otro caso devuelve null y ajusta el
// contador (un ping que no califica ROMPE la consecutividad).
const evaluarSaltoParada = (
    unidadId,
    recorrido,
    paradas,
    indiceUltimaParada,
    direccion,
    latitud,
    longitud,
    precision
) => {

    const paso = direccion === "regreso" ? -1 : 1;

    let candidata = null;
    let indiceCandidata = null;

    for (let j = 2; j <= VENTANA_SALTO_PARADAS; j++) {

        const indice = indiceUltimaParada + paso * j;

        if (indice < 0 || indice >= paradas.length) {
            break;
        }

        const parada = paradas[indice];

        if (
            !coordenadasValidas(parada.latitud, parada.longitud)
        ) {
            continue;
        }

        const distancia = calcularDistanciaMetros(
            latitud,
            longitud,
            parada.latitud,
            parada.longitud
        );

        if (distancia <= RADIO_LLEGADA_METROS) {
            candidata = parada;
            indiceCandidata = indice;
            break;
        }

    }

    if (!candidata) {
        candidatosSalto.delete(unidadId);
        return null;
    }

    if (
        precision === null ||
        precision > PRECISION_MAXIMA_SALTO_METROS
    ) {
        candidatosSalto.delete(unidadId);
        return null;
    }

    const previo = candidatosSalto.get(unidadId);
    const ahoraMs = Date.now();

    let contador = 1;

    if (
        previo &&
        previo.recorridoId === recorrido.id &&
        previo.paradaId === candidata.id
    ) {

        const saltoMetros = calcularDistanciaMetros(
            previo.lat,
            previo.lng,
            latitud,
            longitud
        );

        const segundos =
            Math.max((ahoraMs - previo.ts) / 1000, 0.5);

        const velocidadImplicitaKmh =
            (saltoMetros / segundos) * 3.6;

        if (
            velocidadImplicitaKmh <= VELOCIDAD_MAXIMA_SALTO_KMH
        ) {
            contador = previo.contador + 1;
        }

    }

    if (contador < PINGS_CONFIRMACION_SALTO) {

        candidatosSalto.set(unidadId, {
            recorridoId: recorrido.id,
            paradaId: candidata.id,
            contador,
            lat: latitud,
            lng: longitud,
            ts: ahoraMs,
        });

        return null;

    }

    candidatosSalto.delete(unidadId);

    const omitidas = [];

    for (
        let indice = indiceUltimaParada + paso;
        indice !== indiceCandidata;
        indice += paso
    ) {
        omitidas.push(paradas[indice]);
    }

    return {
        parada: candidata,
        indice: indiceCandidata,
        omitidas,
    };

};


// =========================================================
// VALIDAR COORDENADAS
// =========================================================

const coordenadasValidas = (latitud, longitud) => {

    if (
        latitud === null ||
        latitud === undefined ||
        latitud === "" ||
        longitud === null ||
        longitud === undefined ||
        longitud === ""
    ) {
        return false;
    }

    const lat = Number(latitud);
    const lng = Number(longitud);

    return (
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180
    );

};


// Numero finito >= 0 o null (se degrada sin error).
const numeroNoNegativoONull = (valor) => {

    if (
        valor === null ||
        valor === undefined ||
        valor === ""
    ) {
        return null;
    }

    const numero = Number(valor);

    if (!Number.isFinite(numero) || numero < 0) {
        return null;
    }

    return numero;

};


// Rumbo 0..360 o null.
const rumboONull = (valor) => {

    const numero = numeroNoNegativoONull(valor);

    if (numero === null || numero > 360) {
        return null;
    }

    return numero;

};


// =========================================================
// FORMATEAR PARADA
// =========================================================

const formatearParada = (parada) => {

    if (!parada) {
        return null;
    }

    return {
        id: parada.id,
        nombre: parada.nombre,
        orden: parada.orden,
        latitud: parada.latitud,
        longitud: parada.longitud,
    };

};


// =========================================================
// AVANCE DIRECCIONAL (la ruta NO es circular)
//
//   ida:     orden ascendente;  despues de la ultima -> null
//   regreso: orden descendente; antes de la primera  -> null
// =========================================================

const indiceSiguienteParada = (
    indiceActual,
    direccion,
    totalParadas
) => {

    if (direccion === "regreso") {
        return indiceActual - 1 >= 0
            ? indiceActual - 1
            : null;
    }

    // 'ida' (y fuente simulador sin recorrido)
    return indiceActual + 1 < totalParadas
        ? indiceActual + 1
        : null;

};


// =========================================================
// BUSCAR PARADA MAS CERCANA (inicializacion del progreso)
// =========================================================

const buscarParadaMasCercana = (
    latitud,
    longitud,
    paradas
) => {

    let paradaMasCercana = null;
    let indiceParada = -1;
    let menorDistanciaMetros = Infinity;

    paradas.forEach((parada, indice) => {

        if (
            !coordenadasValidas(
                parada.latitud,
                parada.longitud
            )
        ) {
            return;
        }

        const distanciaMetros = calcularDistanciaMetros(
            latitud,
            longitud,
            parada.latitud,
            parada.longitud
        );

        if (distanciaMetros < menorDistanciaMetros) {
            paradaMasCercana = parada;
            indiceParada = indice;
            menorDistanciaMetros = distanciaMetros;
        }

    });

    if (!paradaMasCercana) {
        return null;
    }

    return {
        parada: paradaMasCercana,
        indice: indiceParada,
        distanciaMetros: menorDistanciaMetros,
    };

};


// =========================================================
// ACTUALIZAR UBICACION Y PROGRESO DE UNA UNIDAD
//
// Fuente 'real' (chofer):
//   - exige un viaje abierto (esperando_salida / en_ruta /
//     en_destino) asociado a la unidad
//   - resuelve la transicion de salida pendiente
//   - el avance de paradas solo ocurre 'en_ruta' y respeta
//     la direccion del viaje (sin comportamiento circular)
//   - al alcanzar la parada destino: en_ruta -> en_destino
//   - cada ping se guarda en historial_gps con recorrido_id,
//     velocidad y rumbo si estan disponibles
//
// Fuente 'simulador' (solo desarrollo): no requiere viaje;
// avanza como 'ida' y se detiene en el ultimo extremo.
// =========================================================

const actualizarUbicacionUnidad = async (
    unidadId,
    latitud,
    longitud,
    opciones = {}
) => {

    const id = Number(unidadId);
    const nuevaLatitud = Number(latitud);
    const nuevaLongitud = Number(longitud);

    const {
        precisionGpsMetros = null,
        velocidadKmh = null,
        rumboGrados = null,
        fuenteGps = "simulador",
        firebaseUid = null,
        rolUsuario = null,
    } = opciones;

    const precision =
        numeroNoNegativoONull(precisionGpsMetros);

    // Cota superior: un fix espurio (emuladores/chips defectuosos
    // reportan velocidades absurdas) desbordaria NUMERIC(6,2) y
    // tumbaria el ping con un 500. Nada real supera 300 km/h.
    const velocidadCruda =
        numeroNoNegativoONull(velocidadKmh);

    const velocidad =
        velocidadCruda !== null && velocidadCruda > 300
            ? null
            : velocidadCruda;

    const rumbo =
        rumboONull(rumboGrados);

    if (
        fuenteGps !== "simulador" &&
        fuenteGps !== "real"
    ) {
        return { error: "DATOS_GPS_INVALIDOS" };
    }

    if (
        !Number.isInteger(id) ||
        id <= 0 ||
        !coordenadasValidas(latitud, longitud)
    ) {
        return { error: "DATOS_GPS_INVALIDOS" };
    }

    const cliente = await pool.connect();

    try {

        await cliente.query("BEGIN");

        // =====================================================
        // 1. BLOQUEAR Y OBTENER UNIDAD
        // =====================================================

        const unidadResultado = await cliente.query(
            `
            SELECT
                id, ruta_id, nombre, latitud, longitud, estado,
                ultima_parada_id, ultima_actualizacion_gps,
                precision_gps_metros, fuente_gps, chofer_uid

            FROM unidades
            WHERE id = $1
            FOR UPDATE
            `,
            [id]
        );

        if (unidadResultado.rows.length === 0) {
            await cliente.query("ROLLBACK");
            return { error: "UNIDAD_NO_ENCONTRADA" };
        }

        const unidad = unidadResultado.rows[0];

        // =====================================================
        // 1.1 AUTORIZACION SOBRE LA UNIDAD (fuente real)
        // =====================================================

        if (fuenteGps === "real") {

            if (!firebaseUid) {
                await cliente.query("ROLLBACK");
                return { error: "USUARIO_GPS_NO_IDENTIFICADO" };
            }

            if (
                rolUsuario !== "chofer" &&
                rolUsuario !== "admin"
            ) {
                await cliente.query("ROLLBACK");
                return { error: "ROL_GPS_NO_AUTORIZADO" };
            }

            if (
                rolUsuario === "chofer" &&
                unidad.chofer_uid !== firebaseUid
            ) {
                await cliente.query("ROLLBACK");
                return { error: "UNIDAD_NO_ASIGNADA_CHOFER" };
            }

        }

        // =====================================================
        // 1.2 VIAJE ABIERTO (obligatorio para GPS real)
        // =====================================================

        let recorrido = null;

        if (fuenteGps === "real") {

            recorrido = await obtenerRecorridoAbierto(
                cliente,
                id,
                { bloquear: true }
            );

            if (!recorrido) {
                await cliente.query("ROLLBACK");
                return { error: "RECORRIDO_NO_ACTIVO" };
            }

            // Transicion oficial: si la hora programada ya
            // llego, el viaje pasa a en_ruta aqui mismo.
            recorrido = await resolverTransicionSalida(
                cliente,
                recorrido
            );

        }

        const direccion =
            recorrido?.direccion || "ida";

        const avancePermitido =
            fuenteGps === "simulador" ||
            (recorrido && recorrido.estado === "en_ruta");

        // =====================================================
        // 2. PARADAS DE LA RUTA (orden ascendente)
        // =====================================================

        const paradasResultado = await cliente.query(
            `
            SELECT id, ruta_id, nombre, orden, latitud, longitud
            FROM paradas
            WHERE ruta_id = $1
            ORDER BY orden ASC
            `,
            [unidad.ruta_id]
        );

        const paradas = paradasResultado.rows;

        if (paradas.length === 0) {
            await cliente.query("ROLLBACK");
            return { error: "RUTA_SIN_PARADAS" };
        }

        // =====================================================
        // 3. ULTIMA PARADA REGISTRADA
        // =====================================================

        let ultimaParadaId = unidad.ultima_parada_id;
        let indiceUltimaParada = -1;
        let paradaAlcanzada = null;
        let paradasOmitidas = [];
        let distanciaParadaEvaluadaMetros = null;

        if (ultimaParadaId !== null) {

            indiceUltimaParada = paradas.findIndex(
                (parada) => parada.id === ultimaParadaId
            );

            if (indiceUltimaParada === -1) {
                await cliente.query("ROLLBACK");
                return { error: "ESTADO_RECORRIDO_INVALIDO" };
            }

        }

        // =====================================================
        // 4. SIN ANCLA: ADOPTAR LA PARADA REAL MAS CERCANA
        //    (solo si esta dentro del radio de llegada)
        // =====================================================

        if (
            indiceUltimaParada === -1 &&
            avancePermitido
        ) {

            const referenciaInicial = buscarParadaMasCercana(
                nuevaLatitud,
                nuevaLongitud,
                paradas
            );

            if (!referenciaInicial) {
                await cliente.query("ROLLBACK");
                return { error: "PARADAS_SIN_COORDENADAS" };
            }

            distanciaParadaEvaluadaMetros =
                referenciaInicial.distanciaMetros;

            if (
                referenciaInicial.distanciaMetros <=
                RADIO_LLEGADA_METROS
            ) {
                ultimaParadaId = referenciaInicial.parada.id;
                indiceUltimaParada = referenciaInicial.indice;
                paradaAlcanzada = referenciaInicial.parada;
            }

        }

        // =====================================================
        // 5. EVALUAR LA SIGUIENTE PARADA SEGUN DIRECCION
        //    (N+1: un solo ping, igual que siempre) Y, si no
        //    se confirma, la VENTANA N+2..N+3 con evidencia
        //    multiple (recuperacion ante paradas omitidas).
        // =====================================================

        if (
            avancePermitido &&
            indiceUltimaParada !== -1 &&
            !paradaAlcanzada
        ) {

            const indiceEsperado = indiceSiguienteParada(
                indiceUltimaParada,
                direccion,
                paradas.length
            );

            if (indiceEsperado !== null) {

                const paradaEsperada = paradas[indiceEsperado];

                if (
                    !coordenadasValidas(
                        paradaEsperada.latitud,
                        paradaEsperada.longitud
                    )
                ) {
                    await cliente.query("ROLLBACK");
                    return {
                        error: "SIGUIENTE_PARADA_SIN_COORDENADAS",
                    };
                }

                distanciaParadaEvaluadaMetros =
                    calcularDistanciaMetros(
                        nuevaLatitud,
                        nuevaLongitud,
                        paradaEsperada.latitud,
                        paradaEsperada.longitud
                    );

                if (
                    distanciaParadaEvaluadaMetros <=
                    RADIO_LLEGADA_METROS
                ) {
                    ultimaParadaId = paradaEsperada.id;
                    indiceUltimaParada = indiceEsperado;
                    paradaAlcanzada = paradaEsperada;
                }

            }

            if (paradaAlcanzada) {

                // Avance normal: cualquier conteo de salto
                // pendiente deja de ser valido.
                candidatosSalto.delete(id);

            } else if (recorrido) {

                // Solo viajes reales (el simulador conserva el
                // comportamiento N+1 de siempre).
                const salto = evaluarSaltoParada(
                    id,
                    recorrido,
                    paradas,
                    indiceUltimaParada,
                    direccion,
                    nuevaLatitud,
                    nuevaLongitud,
                    precision
                );

                if (salto) {
                    ultimaParadaId = salto.parada.id;
                    indiceUltimaParada = salto.indice;
                    paradaAlcanzada = salto.parada;
                    paradasOmitidas = salto.omitidas;

                    registrarNoConfirmadas(
                        recorrido.id,
                        paradasOmitidas
                    );
                }

            }

        }

        // =====================================================
        // 5.1 LLEGADA AL DESTINO: en_ruta -> en_destino
        // =====================================================

        let llegoDestino = false;

        if (
            recorrido &&
            recorrido.estado === "en_ruta" &&
            ultimaParadaId !== null &&
            ultimaParadaId === recorrido.destino_parada_id
        ) {

            await cliente.query(
                `
                UPDATE recorridos
                SET estado = 'en_destino',
                    hora_llegada_destino = NOW()
                WHERE id = $1
                  AND estado = 'en_ruta'
                `,
                [recorrido.id]
            );

            recorrido = {
                ...recorrido,
                estado: "en_destino",
            };

            llegoDestino = true;

        }

        // =====================================================
        // 6. GUARDAR UBICACION Y DATOS GPS EN LA UNIDAD
        // =====================================================

        const unidadActualizadaResultado = await cliente.query(
            `
            UPDATE unidades
            SET
                latitud = $1,
                longitud = $2,
                ultima_parada_id = $3,
                ultima_actualizacion_gps = CURRENT_TIMESTAMP,
                precision_gps_metros = $4,
                fuente_gps = $5

            WHERE id = $6

            RETURNING
                id, ruta_id, nombre, latitud, longitud, estado,
                ultima_parada_id, ultima_actualizacion_gps,
                precision_gps_metros, fuente_gps
            `,
            [
                nuevaLatitud,
                nuevaLongitud,
                ultimaParadaId,
                precision,
                fuenteGps,
                id,
            ]
        );

        const unidadActualizada =
            unidadActualizadaResultado.rows[0];

        // =====================================================
        // 7. HISTORIAL GPS (asociado al viaje)
        // =====================================================

        await cliente.query(
            `
            INSERT INTO historial_gps (
                unidad_id,
                firebase_uid,
                recorrido_id,
                latitud,
                longitud,
                precision_metros,
                velocidad_kmh,
                rumbo_grados,
                fuente_gps
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            `,
            [
                id,
                firebaseUid,
                recorrido ? recorrido.id : null,
                nuevaLatitud,
                nuevaLongitud,
                precision,
                velocidad,
                rumbo,
                fuenteGps,
            ]
        );

        // =====================================================
        // 8. ULTIMA Y SIGUIENTE PARADA (para la respuesta)
        // =====================================================

        let ultimaParada = null;
        let siguienteParada = null;
        let distanciaSiguienteParadaMetros = null;

        if (indiceUltimaParada !== -1) {

            ultimaParada = paradas[indiceUltimaParada];

            const indiceSiguiente = indiceSiguienteParada(
                indiceUltimaParada,
                direccion,
                paradas.length
            );

            if (indiceSiguiente !== null) {
                siguienteParada = paradas[indiceSiguiente];
            }

        } else if (recorrido) {

            // Sin ancla todavia: el primer objetivo es el origen
            // del viaje (donde el chofer declaro estar).
            siguienteParada =
                paradas.find(
                    (parada) =>
                        parada.id === recorrido.origen_parada_id
                ) || null;

        }

        if (
            siguienteParada &&
            coordenadasValidas(
                siguienteParada.latitud,
                siguienteParada.longitud
            )
        ) {
            distanciaSiguienteParadaMetros =
                calcularDistanciaMetros(
                    nuevaLatitud,
                    nuevaLongitud,
                    siguienteParada.latitud,
                    siguienteParada.longitud
                );
        }

        await cliente.query("COMMIT");

        // =====================================================
        // 8.1 EVENTOS DE TIEMPO REAL (SOLO despues del COMMIT)
        // =====================================================

        const destinoEventos = {
            rutaId: unidadActualizada.ruta_id,
            unidadId: unidadActualizada.id,
            choferUid: unidad.chofer_uid,
        };

        // Transicion de salida resuelta durante este ping.
        // Payload COMPLETO (formatearRecorrido), igual que los
        // demas emisores: sin origen/destino el estudiante
        // corrompia su trazo de progreso (hallazgo I1).
        if (recorrido?._acabaDeIniciar) {
            eventos.emitirViajeIniciado(
                destinoEventos,
                formatearRecorrido(recorrido)
            );
        }

        // Posicion en vivo (payload compacto para el mapa)
        eventos.emitirUbicacionUnidad(destinoEventos, {
            latitud: unidadActualizada.latitud,
            longitud: unidadActualizada.longitud,
            precision_gps_metros:
                unidadActualizada.precision_gps_metros,
            fuente_gps: unidadActualizada.fuente_gps,
            estado_recorrido: recorrido ? recorrido.estado : null,
            direccion: recorrido ? recorrido.direccion : null,
            ultima_parada_id:
                unidadActualizada.ultima_parada_id,
            siguiente_parada: siguienteParada
                ? {
                    id: siguienteParada.id,
                    nombre: siguienteParada.nombre,
                }
                : null,
        });

        if (paradaAlcanzada) {
            eventos.emitirParadaAlcanzada(destinoEventos, {
                recorridoId: recorrido ? recorrido.id : null,
                direccion: recorrido ? recorrido.direccion : null,
                parada: formatearParada(paradaAlcanzada),
                siguiente_parada:
                    formatearParada(siguienteParada),

                // Paradas intermedias NO CONFIRMADAS cuando el
                // avance fue por salto (ventana N+2..N+3).
                // Vacio en el avance normal N+1.
                omitidas: paradasOmitidas.map(formatearParada),
            });
        }

        if (llegoDestino) {
            eventos.emitirViajeEnDestino(destinoEventos, {
                recorridoId: recorrido.id,
                direccion: recorrido.direccion,
                destino: formatearParada(ultimaParada),
            });
        }

        // =====================================================
        // 9. RESPUESTA (sin chofer_uid: dato interno)
        // =====================================================

        return {

            horaServidor: horaServidor(),

            unidad: {
                id: unidadActualizada.id,
                ruta_id: unidadActualizada.ruta_id,
                nombre: unidadActualizada.nombre,
                latitud: unidadActualizada.latitud,
                longitud: unidadActualizada.longitud,
                estado: unidadActualizada.estado,
                ultima_parada_id:
                    unidadActualizada.ultima_parada_id,
                ultima_actualizacion_gps:
                    unidadActualizada.ultima_actualizacion_gps,
                precision_gps_metros:
                    unidadActualizada.precision_gps_metros,
                fuente_gps: unidadActualizada.fuente_gps,
            },

            recorrido: recorrido
                ? {
                    id: recorrido.id,
                    estado: recorrido.estado,
                    direccion: recorrido.direccion,
                    origen_parada_id:
                        recorrido.origen_parada_id,
                    destino_parada_id:
                        recorrido.destino_parada_id,
                    hora_programada_salida:
                        recorrido.hora_programada_salida,
                    hora_inicio_real:
                        recorrido.hora_inicio_real,
                    paradas_no_confirmadas:
                        noConfirmadasPorRecorrido.get(
                            recorrido.id
                        ) || [],
                }
                : null,

            seguimiento: {
                radio_llegada_metros: RADIO_LLEGADA_METROS,
                parada_alcanzada:
                    formatearParada(paradaAlcanzada),
                ultima_parada:
                    formatearParada(ultimaParada),
                siguiente_parada:
                    formatearParada(siguienteParada),
                distancia_parada_evaluada_metros:
                    distanciaParadaEvaluadaMetros,
                distancia_siguiente_parada_metros:
                    distanciaSiguienteParadaMetros,
                llego_destino: llegoDestino,

                // Solo cuando este ping confirmo un salto:
                // las intermedias que quedaron sin confirmar.
                paradas_omitidas:
                    paradasOmitidas.map(formatearParada),

                // Compatibilidad con clientes actuales: la ruta
                // ya NO es circular, este flag queda siempre false.
                reinicia_recorrido: false,
            },

        };

    } catch (error) {

        await cliente.query("ROLLBACK").catch(() => {});
        throw error;

    } finally {

        cliente.release();

    }

};


// =========================================================
// OBTENER UBICACION ACTUAL DE UNA UNIDAD (publico)
//
// Antes de leer, resuelve la transicion de salida pendiente:
// el estado oficial nunca depende del reloj del cliente.
// No expone chofer_uid (dato interno).
// =========================================================

const obtenerUbicacionUnidad = async (unidadId) => {

    const id = Number(unidadId);

    if (!Number.isInteger(id) || id <= 0) {
        return { error: "DATOS_GPS_INVALIDOS" };
    }

    // Transicion perezosa (esperando_salida -> en_ruta)
    await resolverSalidasVencidasUnidad(id);

    const resultado = await pool.query(
        `
        SELECT
            u.id,
            u.ruta_id,
            u.nombre,
            u.latitud,
            u.longitud,
            u.estado,
            u.ultima_parada_id,
            u.ultima_actualizacion_gps,
            u.precision_gps_metros,
            u.fuente_gps,
            u.espera_parada_id,
            u.espera_sale_en,
            pe.nombre AS espera_parada_nombre,
            u.incidente_tipo,
            u.incidente_mensaje,
            u.incidente_en,
            r.nombre AS ruta_nombre,
            r.color AS ruta_color,

            EXTRACT(
                EPOCH FROM (
                    CURRENT_TIMESTAMP - u.ultima_actualizacion_gps
                )
            )::INTEGER AS segundos_desde_actualizacion,

            EXTRACT(
                EPOCH FROM (
                    u.espera_sale_en - CURRENT_TIMESTAMP
                )
            )::INTEGER AS espera_segundos_restantes,

            EXTRACT(
                EPOCH FROM (
                    CURRENT_TIMESTAMP - u.incidente_en
                )
            )::INTEGER AS incidente_segundos

        FROM unidades u

        INNER JOIN rutas r ON r.id = u.ruta_id
        LEFT JOIN paradas pe ON pe.id = u.espera_parada_id

        WHERE u.id = $1
        `,
        [id]
    );

    if (resultado.rows.length === 0) {
        return { error: "UNIDAD_NO_ENCONTRADA" };
    }

    const unidad = resultado.rows[0];

    // Viaje abierto (informacion oficial para los clientes)
    const viajeResultado = await pool.query(
        `
        SELECT
            r.id,
            r.estado,
            r.direccion,
            r.origen_parada_id,
            r.destino_parada_id,
            r.hora_programada_salida,
            r.hora_inicio_real,
            r.hora_llegada_destino,
            po.nombre AS origen_nombre,
            pd.nombre AS destino_nombre,

            EXTRACT(
                EPOCH FROM (
                    r.hora_programada_salida - CURRENT_TIMESTAMP
                )
            )::INTEGER AS segundos_para_salida

        FROM recorridos r
        LEFT JOIN paradas po ON po.id = r.origen_parada_id
        LEFT JOIN paradas pd ON pd.id = r.destino_parada_id

        WHERE r.unidad_id = $1
          AND r.estado IN ('esperando_salida', 'en_ruta', 'en_destino')

        LIMIT 1
        `,
        [id]
    );

    const viajeFila = viajeResultado.rows[0] || null;

    const viaje = viajeFila
        ? {
            recorrido_id: viajeFila.id,
            estado: viajeFila.estado,
            direccion: viajeFila.direccion,
            origen: {
                id: viajeFila.origen_parada_id,
                nombre: viajeFila.origen_nombre,
            },
            destino: {
                id: viajeFila.destino_parada_id,
                nombre: viajeFila.destino_nombre,
            },
            hora_programada_salida:
                viajeFila.hora_programada_salida,
            segundos_para_salida:
                viajeFila.estado === "esperando_salida" &&
                viajeFila.segundos_para_salida !== null
                    ? Math.max(
                        0,
                        Number(viajeFila.segundos_para_salida)
                    )
                    : null,
            hora_inicio_real: viajeFila.hora_inicio_real,
            hora_llegada_destino:
                viajeFila.hora_llegada_destino,

            // Paradas saltadas sin confirmacion en este viaje
            // (evidencia en memoria; ver evaluarSaltoParada).
            paradas_no_confirmadas:
                noConfirmadasPorRecorrido.get(viajeFila.id) ||
                [],
        }
        : null;

    const segundosDesdeActualizacion =
        unidad.segundos_desde_actualizacion === null
            ? null
            : Number(unidad.segundos_desde_actualizacion);

    const gpsReciente =
        segundosDesdeActualizacion !== null &&
        segundosDesdeActualizacion <=
            TIEMPO_UNIDAD_EN_LINEA_SEGUNDOS;

    const enLinea =
        unidad.estado === "en_servicio" &&
        unidad.fuente_gps === "real" &&
        gpsReciente;

    // Temporizador de salida legado (unidades.espera_*):
    // se mantiene por compatibilidad con las apps actuales.
    const esperaSegundos =
        unidad.espera_segundos_restantes === null
            ? null
            : Number(unidad.espera_segundos_restantes);

    const espera =
        unidad.espera_sale_en &&
        esperaSegundos !== null &&
        esperaSegundos > 0
            ? {
                parada_id: unidad.espera_parada_id,
                parada_nombre: unidad.espera_parada_nombre,
                sale_en: unidad.espera_sale_en,
                segundos_restantes: esperaSegundos,
                minutos_restantes: Math.ceil(esperaSegundos / 60),
            }
            : null;

    // Incidente activo (se ignora si tiene mas de 3 horas)
    const incidenteSegundos =
        unidad.incidente_segundos === null
            ? null
            : Number(unidad.incidente_segundos);

    const incidente =
        unidad.incidente_tipo &&
        incidenteSegundos !== null &&
        incidenteSegundos <= 3 * 3600
            ? {
                tipo: unidad.incidente_tipo,
                mensaje: unidad.incidente_mensaje,
                reportado_en: unidad.incidente_en,
            }
            : null;

    return {

        horaServidor: horaServidor(),

        espera,

        incidente,

        viaje,

        unidad: {
            id: unidad.id,
            nombre: unidad.nombre,
            estado: unidad.estado,
            latitud: unidad.latitud,
            longitud: unidad.longitud,
            ultima_parada_id: unidad.ultima_parada_id,
            ultima_actualizacion_gps:
                unidad.ultima_actualizacion_gps,
            precision_gps_metros:
                unidad.precision_gps_metros,
            fuente_gps: unidad.fuente_gps,
        },

        ruta: {
            id: unidad.ruta_id,
            nombre: unidad.ruta_nombre,
            color: unidad.ruta_color,
        },

        conexion: {
            en_linea: enLinea,
            gps_reciente: gpsReciente,
            segundos_desde_actualizacion:
                segundosDesdeActualizacion,
            limite_en_linea_segundos:
                TIEMPO_UNIDAD_EN_LINEA_SEGUNDOS,
        },

    };

};


// =========================================================
// EXPORTACIONES
// =========================================================

module.exports = {
    RADIO_LLEGADA_METROS,
    TIEMPO_UNIDAD_EN_LINEA_SEGUNDOS,
    actualizarUbicacionUnidad,
    obtenerUbicacionUnidad,
};
