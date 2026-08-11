# Ruta Durango — Guía de prueba de campo

Preparada al cierre de la Fase 7. Objetivo: validar el flujo completo
con 2 teléfonos Android + PC en la Ruta Azul real.

---

## 1. Conectividad (verificada)

- Backend escucha en **0.0.0.0:3000** (todas las interfaces) — verificado.
- `GET http://192.168.4.100:3000/api/health` responde 200 — verificado.
- Firewall de Windows: node.exe tiene **entrada permitida** (perfiles
  Private y Public) — verificado.
- **Los 3 dispositivos deben estar en la MISMA red Wi‑Fi que la PC.**
- URL que usan los teléfonos: con **Expo Go la IP se autodetecta** del
  host de Metro (funciona en cualquier red). El respaldo `IP_MANUAL`
  (solo para builds sin Metro) quedó en `192.168.4.100`; si el día de
  la prueba la PC tiene otra IP (`ipconfig`), Expo Go seguirá
  funcionando igual — no hay que tocar nada.

## 2. Arranque del sistema (comandos reales)

Requisitos previos: PostgreSQL corriendo como servicio,
`backend/.env` y `backend/firebase-service-account.json` presentes.

```
Terminal 1 — BACKEND
  cd backend
  npm run dev            # nodemon src/app.js → puerto 3000
  # Debe imprimir: "Tiempo real (Socket.IO) habilitado"

Terminal 2 — APP CHOFER (Metro en puerto 8081)
  cd app-chofer
  npx expo start
  # Escanear el QR con Expo Go en el TELEFONO 1

Terminal 3 — APP ESTUDIANTE (Metro pedirá otro puerto, aceptar 8082)
  cd app-estudiante
  npx expo start
  # Escanear el QR con Expo Go en el TELEFONO 2

Terminal 4 — PANEL WEB
  cd frontend
  npm run dev            # Vite → abrir la URL que imprima (localhost:5173)
```

## 3. Configuración de los teléfonos

| Punto | Detalle |
|---|---|
| App a instalar | **Expo Go** (Play Store) en ambos teléfonos |
| Modo | Expo Go (no hay development build; no se necesita Google Maps API key en Expo Go) |
| Conexión | Misma Wi‑Fi que la PC → escanear el QR de su terminal |
| Cuentas | Teléfono 1: cuenta CHOFER de prueba (jorge@ejemplo.com). Teléfono 2: cuenta ESTUDIANTE de prueba |
| Permisos GPS (chofer) | "Permitir ubicación" → **Mientras se usa** (Expo Go no soporta background: mantener la app ABIERTA y pantalla encendida durante el recorrido; la app ya lo avisa y mantiene la pantalla despierta) |
| Permisos GPS (estudiante) | "Mientras se usa" (solo para el punto azul; opcional) |
| Ubicación del teléfono | GPS del sistema ACTIVADO, precisión alta |
| Probar acceso al backend | En el navegador del teléfono abrir `http://<IP-de-la-PC>:3000/api/health` → debe verse el JSON |
| Verificar Socket.IO | Chofer: la tarjeta GPS dice "… · **tiempo real**". Web: chip verde "**Tiempo real conectado**". Estudiante: SIN banner "Reconectando…" |

Nota Expo Go vs background: la prueba de pantalla bloqueada/background
(resiliencia A/B) tendrá alcance limitado en Expo Go; el rastreo en
segundo plano completo requiere un development build (fase posterior).

## 4. Antes de salir a la ruta

1. Confirmar backup: `C:\tmp\ruta_durango_backup_pre_fase7_2026-08-08.sql` (existe).
2. `ACTIVAR_SIMULADOR_GPS=false` en `backend/.env` (así está).
   **REGLA: el simulador NO es sustituto del GPS físico** — con
   `fuente_gps='simulador'` el bus sale gris y el ETA nunca aparece
   (comportamiento diseñado). La evidencia válida es `fuente_gps='real'`.
3. **REGLA DE RED: LAN, nunca túnel.** No usar `expo start --tunnel`
   (rompe la autodetección de la URL: apuntaría a `xxx.exp.direct:3000`).
   Los 3 dispositivos en la misma Wi‑Fi; backend en `0.0.0.0:3000`.
4. Verificar paradas (solo lectura):
   `SELECT id,nombre,orden,latitud,longitud FROM paradas WHERE ruta_id=1 ORDER BY orden;`
   → 11 filas, orden 1..11, todas con coordenadas, orden 10 = UTD,
   orden 11 = UPD (verificado 2026-08-08: correcto).
5. En el tramo final observar explícitamente **UTD (10) y después
   UPD (11)** — son paradas distintas a ~215 m; el destino de la IDA
   es UPD.
6. Los recorridos de la prueba quedan identificables por fecha/hora en
   `jornadas`/`recorridos` (BD de pruebas; no hay datos de producción).

## 5. Checklist — PRUEBA A (flujo completo)

Marcar Resultado: PASS / FAIL + nota.

| Paso | Acción | Chofer debe mostrar | Estudiante debe mostrar | Web debe mostrar | Resultado |
|---|---|---|---|---|---|
| 1 | Login en ambos teléfonos | Panel del chofer con su unidad "Ruta Azul 01" y ruta | Mapa con ruta y paradas | Login → /monitor | |
| 2 | GPS del teléfono activado | (sin errores de permisos) | — | — | |
| 3 | INICIAR JORNADA | "JORNADA ACTIVA · ¿Desde dónde sales?" | — | Tarjeta "En servicio" = 1 | |
| 4 | Elegir **McDonald's Barrilito** | Modal de minutos | — | — | |
| 5 | Programar salida **10 min** | Cuenta regresiva grande, "McDonalds Barrilito → Universidad Pedagogica", chip **IDA** | Bus con "ESPERANDO SALIDA" y cuenta | "Esperando salida" = 1, detalle con cuenta | |
| 6 | Comparar cronómetros (foto a los 3 a la vez) | MM:SS | **mismo** MM:SS (±1 s) | **mismo** MM:SS | |
| 7 | Cambiar salida 10→5 min | La cuenta salta a ~05:00 | salta sola (sin refrescar) | salta sola | |
| 8 | Cancelar salida | Vuelve a "¿Desde dónde sales?" | Aviso "Salida cancelada" | Chip "SALIDA CANCELADA" | |
| 9 | Nueva salida **2 min** y esperar a 00:00 | Pasa SOLO a "EN RUTA · IDA" | Aviso "¡El camión ya salió!" | Chip "EN RUTA" | |
| 10 | Avanzar físicamente hacia **Parque Nazas** | "PRÓXIMA PARADA Parque Nazas" + distancia bajando | Bus moviéndose en el mapa | marcador moviéndose | |
| 11 | Llegar a Parque Nazas (≤30 m) | Aviso "LLEGASTE A Parque Nazas" | ✓ en lista de paradas | ✓ en detalle | |
| 12–18 | Repetir por: Chedraui, Pemex, Oxxo Nazas, Carhartt, Oxxo C. del Real, Colegio Rex, Oxxo Mezquital | próxima parada avanza EN ORDEN 3→9 | ídem | ídem | |
| 19 | Llegar a **UTD** (orden 10) | próxima = "Universidad Pedagogica" | ídem | ídem | |
| 20 | Llegar a **UPD** (orden 11) | "LLEGASTE A TU DESTINO · UPD" | "LLEGÓ A DESTINO" | chip "LLEGÓ A DESTINO" | |
| 21 | PROGRAMAR REGRESO (ej. 5 min) | "UPD → McDonalds", chip **REGRESO** (sin pedir origen) | nueva cuenta + REGRESO | salida nueva con REGRESO | |
| 22 | Regresar físicamente: paradas en orden **11→1** | próxima parada DESCIENDE (UTD, Oxxo Mezquital, …) — nunca 11→1 directo | lista invertida con ✓ | ídem | |
| 23 | Llegar a **McDonald's Barrilito** | "LLEGASTE A TU DESTINO" | LLEGÓ | LLEGÓ | |
| 24 | FINALIZAR VIAJE (o programar otra salida) | vuelve a jornada sin viaje | bus "SIN SALIDA" | recorrido finalizado en pestaña Recorridos | |
| 25 | FINALIZAR JORNADA (confirmación) | "JORNADA FINALIZADA" | bus gris / fuera de servicio | "Fuera de servicio" = 1, jornada finalizada en pestaña Jornadas | |

## 6. Checklist — resiliencia (hacer DURANTE un viaje de prueba)

| # | Prueba | Cómo provocarla | Qué debe pasar | Resultado |
|---|---|---|---|---|
| A | Pantalla bloqueada (chofer) | Bloquear el teléfono 1 en movimiento | ⚠️ En Expo Go el envío puede pausarse (limitación conocida); registrar el comportamiento REAL y la versión de Android | |
| B | App en background | Cambiar a otra app 1–2 min | Ídem A; al volver, la app resincroniza | |
| C | GPS apagado | Apagar ubicación del sistema | Mensaje "El GPS del teléfono está apagado…" al intentar operar | |
| D | Internet apagado (chofer) | Modo avión con Wi‑Fi/datos off, seguir moviéndose | Banner "Sin conexión… (N ubicaciones guardadas)" y N crece | |
| E | Internet restaurado | Quitar modo avión | El contador N baja a 0; el trazo se recupera EN ORDEN en estudiante/web (sin saltos inventados) | |
| F | Socket caído (web/estudiante) | Apagar Wi‑Fi de la PC unos segundos o reiniciar backend | Web: "Reconectando…" / Estudiante: banner ámbar; NUNCA dice "en vivo" | |
| G | Socket reconectado | Restaurar | Vuelve "Tiempo real conectado" y el estado se resincroniza por REST | |
| H | Cerrar/reabrir app chofer | Matar la app y abrirla | Recupera jornada/viaje/cuenta desde el backend (sin duplicar nada) | |
| I | Recargar panel web (F5) | — | REST → estado actual → socket; no pierde estado | |
| J | Doble toque | Tocar 2 veces rápido INICIAR JORNADA / salida / cancelar / finalizar | Sin duplicados (verificar también en BD) | |
| K | Estado obsoleto | Dejar el chofer sin enviar >2 min | Estudiante/web: "Ubicación no disponible en tiempo real · hace X"; el marcador NO se mueve | |

## 7. Evidencia a recopilar (mínimo útil)

- **Paso 6 (cronómetro)**: 1 foto con los 3 contadores visibles a la vez + hora.
- **Cada llegada a parada**: captura del aviso en el chofer (basta 2–3, no las 11).
- **UPD e IDA/REGRESO**: captura del chip de dirección en los 3 clientes.
- **Resiliencia D/E**: captura del banner con N en cola y captura tras recuperar.
- **Logs**: dejar visible la Terminal 1 (backend); ante cualquier FAIL, copiar las últimas líneas.
- **Al final**, en PostgreSQL:
  `SELECT id, estado, direccion, hora_programada_salida, hora_inicio_real, hora_llegada_destino FROM recorridos ORDER BY id DESC LIMIT 5;`
  `SELECT id, estado, inicio, fin FROM jornadas ORDER BY id DESC LIMIT 3;`
  `SELECT COUNT(*) FROM historial_gps WHERE recorrido_id IS NOT NULL;`
- Registrar modelo y versión de Android de cada teléfono.

## 8. Google Maps

Con **Expo Go no se necesita ninguna API key** (el mapa funciona).
La key de Google Maps solo será necesaria para un build nativo/APK
(fase posterior): `expo.android.config.googleMaps.apiKey` en el
`app.json` de ambas apps.
