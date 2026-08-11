# Ruta Durango — API Backend (Fase 2)

Base: `http://<host>:3000/api`

**Autenticación:** encabezado `Authorization: Bearer <idToken de Firebase>`.
El backend deriva SIEMPRE la identidad del token verificado; `unidad_id` y
`chofer_uid` nunca se aceptan desde el cliente para operaciones del chofer.

**Formato de error:** `{ "error": "<mensaje claro>", "mensaje": "<igual>", "codigo": "<OPCIONAL>" }`
con el código HTTP apropiado (400 validación, 401 sin token, 403 sin permiso,
404 no existe, 409 conflicto de estado, 500 interno).

**Hora del servidor:** todas las respuestas relevantes incluyen
`horaServidor` (ISO 8601). Los clientes deben calcular
`offset = horaServidor - horaLocal` y usar la hora corregida para cualquier
cronómetro. El estado oficial NUNCA depende del reloj del dispositivo.

---

## Máquina de estados

```
JORNADA:    activa ──► finalizada           (no reversible)

RECORRIDO:  esperando_salida ──► en_ruta ──► en_destino ──► finalizado
                   │                                ▲
                   └──► cancelado                   │ (programar la siguiente
                                                      salida lo finaliza)
```

- Un chofer / una unidad: **una** jornada activa y **un** recorrido abierto
  (esperando_salida | en_ruta | en_destino) a la vez — garantizado por
  índices únicos parciales en BD.
- **Transición oficial de salida:** cuando `NOW() >= hora_programada_salida`
  el backend pasa el viaje a `en_ruta` de forma perezosa: se resuelve en cada
  lectura (`GET /chofer/recorrido`, `GET /jornadas/activa`,
  `GET /gps/unidades/:id/ubicacion`) y en cada ping GPS. No requiere cron ni
  depende del `setInterval` del frontend.
- **Dirección:** la ruta NO es circular. `ida` recorre las paradas por
  `orden` ascendente (McDonald's Barrilito → … → UTD → UPD); `regreso` en
  orden descendente. El origen debe ser un **extremo** de la ruta (primera u
  última parada, consultadas de BD — sin IDs fijos); el destino es el extremo
  opuesto.

---

## Jornadas (token + rol chofer/admin)

### POST /api/jornadas/iniciar
Inicia la jornada del chofer autenticado con su unidad asignada y pone la
unidad `en_servicio`.
- Body: — (la unidad se deriva de la asignación)
- 201: `{ mensaje, jornada:{jornadaId, choferUid, unidadId, inicio, fin, estado}, unidad:{unidadId, nombreUnidad, rutaId, ruta, colorRuta}, horaServidor }`
- Errores: 404 sin unidad asignada · 409 `JORNADA_YA_ACTIVA` · 409 `UNIDAD_OCUPADA`

### GET /api/jornadas/activa
Jornada activa del chofer (o `null`) + recorrido abierto con transición
resuelta. Pensado para rehidratar la app al abrirla.
- 200: `{ jornada|null, recorrido|null, horaServidor }`

### POST /api/jornadas/:id/finalizar
- Reglas: debe pertenecer al chofer y estar activa. Si hay viaje
  `esperando_salida` se cancela; `en_destino` se finaliza; `en_ruta` → 409.
  La unidad pasa a `fuera_servicio` y se limpian espera e incidente.
- 200: `{ mensaje, jornada, horaServidor }`
- Errores: 400 id inválido · 403 ajena · 404 no existe · 409 ya finalizada · 409 `VIAJE_EN_CURSO`

---

## Chofer (token + rol chofer/admin)

### GET /api/chofer/unidad
Unidad asignada: `{ unidadId, nombreUnidad, rutaId, ruta, colorRuta, horaServidor }`. 404 si no hay.

### GET /api/chofer/recorrido
Estado OFICIAL del viaje abierto (con transición de salida resuelta).
- 200: `{ recorrido|null, horaServidor }` donde recorrido =
  `{ recorridoId, jornadaId, estado, direccion, origen:{id,nombre}, destino:{id,nombre}, horaProgramadaSalida, horaInicioReal, horaLlegadaDestino, fechaInicio, fechaFin }`

### POST /api/chofer/salida — programar salida
Crea el viaje en `esperando_salida` con hora ABSOLUTA de salida.
- Body: `{ minutos: 1..120, origenParadaId?: number }`
  - La UI ofrece 2/5/10/15/20/30.
  - `origenParadaId` obligatorio en la primera salida de la jornada; en las
    siguientes por defecto es el destino del viaje anterior (si este quedó
    `en_destino`, aquí se finaliza automáticamente).
- 201: recorrido completo (ver arriba) + `{ minutos, salidaEnSegundos, horaServidor }`
- Reglas: jornada activa obligatoria; origen debe ser extremo de la ruta;
  `hora_programada_salida = NOW() + minutos` (TIMESTAMPTZ, servidor).
- Errores: 400 minutos/origen inválidos, `ORIGEN_REQUERIDO` · 409 `SIN_JORNADA_ACTIVA`, `SALIDA_YA_PROGRAMADA`, `VIAJE_EN_CURSO`

### PUT /api/chofer/salida — cambiar salida
- Body: `{ minutos }`. Actualiza `hora_programada_salida` del MISMO viaje.
- 200: igual que programar. Errores: 404 sin salida · 409 `SALIDA_YA_OCURRIO`

### DELETE /api/chofer/salida — cancelar salida
- Viaje → `cancelado` (persistido; no puede reiniciarse).
- 200: recorrido cancelado. Errores: 404 sin salida · 409 `SALIDA_YA_OCURRIO`

### POST /api/chofer/salir — iniciar viaje ahora
Salida anticipada (el chofer es la autoridad en la parada):
`esperando_salida → en_ruta` con `hora_inicio_real = NOW()`. Idempotente si
ya estaba `en_ruta`.
- 200: recorrido. Errores: 404 sin salida · 409 `VIAJE_EN_DESTINO`

### POST /api/chofer/recorrido/finalizar
Finaliza el viaje abierto (`en_ruta`/`en_destino`). La jornada sigue activa
y la unidad sigue `en_servicio`.
- 200: recorrido finalizado. Errores: 404 · 409 `VIAJE_NO_INICIADO`

### GET /api/chofer/historial
Últimos 50 viajes finalizados: incluye `direccion`, `origenNombre`,
`destinoNombre`, `duracionSegundos` (desde `hora_inicio_real` si existe).

### POST/DELETE /api/chofer/incidente
Igual que antes (tipos: averia|trafico|bloqueo|otro; mensaje ≤200).

### LEGADO (app actual; se retira en Fase 4)
- `POST /api/chofer/iniciar` — crea jornada automáticamente si no hay y un
  viaje directamente `en_ruta`; el origen es el extremo real más cercano a la
  posición actual de la unidad.
- `POST /api/chofer/finalizar` — finaliza viaje + jornada, unidad
  `fuera_servicio` (semántica vieja "terminé de trabajar").
- `POST/DELETE /api/chofer/espera` — temporizador `unidades.espera_*`.

---

## GPS

### PUT /api/gps/actualizar (token + rol chofer/admin)
- Body: `{ unidadId, latitud, longitud, precision?, velocidad?, rumbo? }`
- Reglas de seguridad (3 capas): token verificado → rol → la unidad debe
  tener `chofer_uid` = uid del token (admin puede cualquiera). Además exige
  **viaje abierto** de esa unidad (409 `RECORRIDO_NO_ACTIVO` si no hay);
  resuelve la transición de salida; el avance de paradas solo ocurre
  `en_ruta` y respeta la dirección (sin `% N`, sin reinicio circular). Al
  alcanzar la parada destino: `en_ruta → en_destino` (+`hora_llegada_destino`).
- Cada ping se guarda en `historial_gps` con `recorrido_id`, `velocidad_kmh`
  y `rumbo_grados` (NULL si no disponibles — no se inventan).
- 200: `{ horaServidor, unidad (sin chofer_uid), recorrido:{id, estado, direccion, origen_parada_id, destino_parada_id, hora_programada_salida, hora_inicio_real, paradas_no_confirmadas:[ids]}, seguimiento:{radio_llegada_metros, parada_alcanzada, ultima_parada, siguiente_parada, distancia_*, llego_destino, paradas_omitidas:[paradas], reinicia_recorrido:false} }`
- Recuperación ante paradas no confirmadas: además de la siguiente
  parada (N+1, un solo ping dentro del radio), se evalúa la ventana
  N+2..N+3. Saltar exige 3 pings consecutivos dentro del radio de la
  candidata, precisión ≤ 50 m y sin teleport (>120 km/h implícitos)
  entre esos pings. Las intermedias NO se marcan alcanzadas: viajan en
  `paradas_omitidas` (el ping que confirmó) y se acumulan en
  `recorrido.paradas_no_confirmadas` / `viaje.paradas_no_confirmadas`
  (evidencia en memoria del proceso; se pierde al reiniciar el
  backend sin afectar el estado canónico `ultima_parada_id`).

### GET /api/gps/unidades/:unidadId/ubicacion (público)
Resuelve primero la transición de salida pendiente. Ya **no expone
`chofer_uid`**. Respuesta:
- `viaje|null`: `{ recorrido_id, estado, direccion, origen:{id,nombre}, destino:{id,nombre}, hora_programada_salida, segundos_para_salida, hora_inicio_real, hora_llegada_destino }`
- `espera|null` (legado, compatibilidad con apps actuales), `incidente|null`,
  `unidad`, `ruta`, `conexion{en_linea, ...}`, `horaServidor`.

---

## Otros públicos
- `GET /api/rutas`, `GET /api/rutas/:id/paradas`, `GET /api/paradas`,
  `GET /api/unidades` — sin cambios.
- `GET /api/unidades/:id/estimacion` — ahora direccional: incluye
  `direccion`, `llego_destino`; `siguiente_parada`/`tiempo_estimado_minutos`
  son `null` sin viaje abierto o al llegar al destino;
  `reinicia_recorrido` siempre `false`.

## Usuarios
- `GET/PUT /api/usuarios/perfil` — sin cambios de contrato; la creación usa
  `ON CONFLICT` (sin errores por alta concurrente).

## CORS
- `CORS_ORIGENES` (env, lista separada por comas) activa lista blanca para
  navegadores; vacía = permitir todo (desarrollo). Las apps móviles no envían
  `Origin` y siempre pasan. Origen rechazado → 403.
