# Ruta Durango — Tiempo real (Socket.IO, Fase 3)

Un solo servidor HTTP (`src/app.js`):

```
http.Server (puerto 3000)
  ├── Express   (REST — sin cambios, sigue siendo autónomo)
  └── Socket.IO (este canal)
```

El polling REST se conserva como **fallback e hidratación inicial**: un
cliente sin socket sigue funcionando igual que antes.

---

## Conexión y autenticación

```js
import { io } from "socket.io-client";

const socket = io("http://<host>:3000", {
    auth: { token: "<idToken de Firebase>" },   // opcional
});
```

- **Con token**: se verifica con Firebase Admin. Token inválido ⇒ conexión
  rechazada (`connect_error`). Si el rol es chofer/admin, el servidor une el
  socket a su room privada `chofer:<uid>` — el cliente NUNCA puede pedirla.
- **Sin token**: conexión anónima permitida SOLO para rooms públicas
  (la misma información que ya es pública vía REST).
- CORS: misma lista blanca `CORS_ORIGENES` que el REST.

## Rooms

| Room | Acceso | Contenido |
|---|---|---|
| `ruta:<rutaId>` | pública (suscripción) | todos los eventos de las unidades de esa ruta |
| `unidad:<unidadId>` | pública (suscripción) | eventos de una unidad concreta |
| `chofer:<uid>` | privada (solo servidor, desde el token) | eventos de la unidad del chofer |

Suscripción (IDs validados como enteros positivos; nada hardcodeado):

```js
socket.emit("suscribir:ruta", { rutaId: 1 }, (ack) => { /* {ok, horaServidor} */ });
socket.emit("desuscribir:ruta", { rutaId: 1 });
socket.emit("suscribir:unidad", { unidadId: 1 }, cb);
socket.emit("desuscribir:unidad", { unidadId: 1 });
```

Un evento se publica a la **unión** de `ruta:X` + `unidad:Y` + `chofer:Z`;
Socket.IO deduplica (un socket suscrito a varias recibe UNA copia). Escala a
N rutas/unidades/choferes sin cambios.

## Regla crítica de emisión

**Todo evento se emite DESPUÉS del COMMIT en PostgreSQL** — nunca antes.
Los servicios emiten al volver de la transacción; si la transacción falla,
no hay evento. Verificado por prueba automática (al recibir el evento, el
dato ya está consultable en BD). Los eventos NO incluyen `chofer_uid` ni
datos internos.

## Eventos (servidor → cliente)

Todos los payloads incluyen `horaServidor` (ISO), `unidadId` y `rutaId`.
`recorrido` = la misma forma que el REST (`recorridoId, estado, direccion,
origen{id,nombre}, destino{id,nombre}, horaProgramadaSalida, horaInicioReal,
horaLlegadaDestino, …`).

| Evento | Cuándo | Payload adicional |
|---|---|---|
| `salida:programada` | el chofer programa una salida (viaje creado `esperando_salida`) | `recorrido` (+`minutos`, `salidaEnSegundos`) |
| `salida:actualizada` | el chofer cambia los minutos (mismo viaje) | `recorrido` |
| `salida:cancelada` | el chofer cancela (o la jornada cierra una salida pendiente) | `recorrido` |
| `viaje:iniciado` | transición oficial a `en_ruta` (hora vencida resuelta por el backend, `POST /salir`, o inicio legado) | `recorrido` |
| `unidad:ubicacion` | cada ping GPS aceptado | `latitud, longitud, precision_gps_metros, fuente_gps, estado_recorrido, direccion, ultima_parada_id, siguiente_parada{id,nombre}` |
| `parada:alcanzada` | la unidad entra al radio (75 m) de la siguiente parada según dirección, o confirma un salto N+2..N+3 (3 pings consecutivos, precisión ≤50 m, sin teleport) | `recorridoId, direccion, parada, siguiente_parada, omitidas` (paradas intermedias NO confirmadas cuando hubo salto; `[]` en el avance normal) |
| `viaje:en_destino` | llegada a la parada destino (`en_ruta → en_destino`) | `recorridoId, direccion, destino` |
| `viaje:finalizado` † | el viaje abierto se cierra | `recorrido{recorridoId, estado, …}` |
| `jornada:finalizada` | la jornada termina (unidad `fuera_servicio`) | `jornadaId` |

† **Evento adicional no listado originalmente, documentado aquí:** sin él,
los clientes seguirían mostrando un viaje abierto ya inexistente hasta el
siguiente ciclo de polling. Es el complemento simétrico de `viaje:iniciado`.

Notas:
- Cuando programar una salida finaliza automáticamente el viaje anterior
  (`en_destino`), NO se emite `viaje:finalizado` aparte: `salida:programada`
  lo supersede (los clientes reemplazan el estado completo de la unidad).
- La espera legada (`unidades.espera_*`, endpoints `/chofer/espera`) no
  emite eventos: es transitoria y se retira en Fase 4.

## Uso del cronómetro en clientes

1. Al recibir `salida:programada`/`salida:actualizada`:
   `offset = horaServidor - Date.now()`
2. Mostrar `horaProgramadaSalida - (Date.now() + offset)` cada segundo.
3. El paso a EN RUTA lo anuncia `viaje:iniciado` (decisión del backend) —
   el 00:00 local es solo visual.
