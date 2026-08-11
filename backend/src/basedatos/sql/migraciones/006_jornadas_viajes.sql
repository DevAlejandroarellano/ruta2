-- ============================================================
-- Migracion 006: jornadas y viajes con direccion (ida/regreso)
-- ============================================================
-- Requiere haber aplicado: 001, 002, 003, 004, 005.
--
-- Propiedades:
--   * TRANSACCIONAL: todo dentro de BEGIN/COMMIT. Si algo falla,
--     PostgreSQL revierte TODO automaticamente (la BD queda intacta).
--   * IDEMPOTENTE: puede ejecutarse dos veces sin error ni efecto
--     (IF NOT EXISTS / guardas DO $$ / UPDATEs con WHERE que no
--     encuentran filas en la segunda ejecucion).
--   * INCREMENTAL: no borra tablas, ni columnas, ni filas.
--     NUNCA ejecutar schema.sql sobre una BD existente.
-- ============================================================

BEGIN;

-- ------------------------------------------------------------
-- 1. TABLA jornadas
--    Una jornada = turno laboral del chofer con una unidad.
--    Los viajes (recorridos) cuelgan de una jornada.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS jornadas (
    id          SERIAL PRIMARY KEY,
    chofer_uid  VARCHAR(150) NOT NULL,
    unidad_id   INTEGER NOT NULL,
    inicio      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fin         TIMESTAMPTZ NULL,
    estado      VARCHAR(20) NOT NULL DEFAULT 'activa',

    -- RESTRICT: no se puede borrar un usuario con jornadas registradas
    -- (protege el historial operativo).
    CONSTRAINT fk_jornadas_chofer
        FOREIGN KEY (chofer_uid) REFERENCES usuarios(firebase_uid)
        ON DELETE RESTRICT,

    -- CASCADE: si se elimina la unidad, su historial de jornadas
    -- deja de tener sentido (mismo criterio que recorridos en 003).
    CONSTRAINT fk_jornadas_unidad
        FOREIGN KEY (unidad_id) REFERENCES unidades(id)
        ON DELETE CASCADE,

    CONSTRAINT chk_jornadas_estado
        CHECK (estado IN ('activa', 'finalizada')),

    -- Coherencia estado <-> fin: activa nunca tiene fin;
    -- finalizada siempre tiene fin, y fin >= inicio.
    CONSTRAINT chk_jornadas_fin_estado CHECK (
        (estado = 'activa'     AND fin IS NULL) OR
        (estado = 'finalizada' AND fin IS NOT NULL AND fin >= inicio)
    )
);

-- Regla de negocio en BD: UNA sola jornada activa por chofer
-- y UNA sola jornada activa por unidad (indices unicos parciales).
CREATE UNIQUE INDEX IF NOT EXISTS uq_jornadas_chofer_activa
    ON jornadas (chofer_uid) WHERE estado = 'activa';

CREATE UNIQUE INDEX IF NOT EXISTS uq_jornadas_unidad_activa
    ON jornadas (unidad_id) WHERE estado = 'activa';

CREATE INDEX IF NOT EXISTS idx_jornadas_chofer_inicio
    ON jornadas (chofer_uid, inicio DESC);

-- ------------------------------------------------------------
-- 2. LIMPIEZA DE DATOS LEGADOS EN recorridos
--    (imprescindible ANTES de crear los indices unicos parciales)
--
--    Los recorridos con estado 'activo' son huerfanos del modelo
--    anterior (quedaban abiertos si el chofer cerraba la app; no
--    hay forma de saber cuando terminaron realmente). Se cierran
--    como 'finalizado' usando su ultima evidencia temporal.
--    En la segunda ejecucion este UPDATE no encuentra filas (no-op).
-- ------------------------------------------------------------
UPDATE recorridos
   SET estado    = 'finalizado',
       fecha_fin = COALESCE(fecha_fin, NOW())
 WHERE estado = 'activo';

-- ------------------------------------------------------------
-- 3. CORRECCIONES DE INTEGRIDAD EN recorridos (deuda de la 003)
-- ------------------------------------------------------------

-- 3.1 chofer_uid: VARCHAR(128) -> VARCHAR(150), para igualar a
--     usuarios.firebase_uid. Ampliacion de tipo: sin perdida de datos.
ALTER TABLE recorridos
    ALTER COLUMN chofer_uid TYPE VARCHAR(150);

-- 3.2 FK que faltaba hacia usuarios. Si existiera algun uid huerfano
--     (chofer borrado), este paso falla y la transaccion entera se
--     revierte: la BD queda intacta y se reporta el dato inconsistente.
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'fk_recorridos_chofer'
    ) THEN
        ALTER TABLE recorridos
            ADD CONSTRAINT fk_recorridos_chofer
            FOREIGN KEY (chofer_uid) REFERENCES usuarios(firebase_uid)
            ON DELETE RESTRICT;
    END IF;
END $$;

-- 3.3 fecha_inicio / fecha_fin: TIMESTAMP -> TIMESTAMPTZ.
--     Los valores existentes fueron escritos por NOW() en la zona
--     horaria del servidor, por lo que se reinterpretan con esa misma
--     zona (current_setting('TimeZone')): el instante representado
--     no cambia. Guarda de idempotencia: solo convierte si la columna
--     sigue siendo "timestamp without time zone".
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'recorridos'
          AND column_name = 'fecha_inicio'
          AND data_type = 'timestamp without time zone'
    ) THEN
        ALTER TABLE recorridos
            ALTER COLUMN fecha_inicio TYPE TIMESTAMPTZ
                USING fecha_inicio AT TIME ZONE current_setting('TimeZone'),
            ALTER COLUMN fecha_fin TYPE TIMESTAMPTZ
                USING fecha_fin AT TIME ZONE current_setting('TimeZone');
    END IF;
END $$;

-- ------------------------------------------------------------
-- 4. NUEVAS COLUMNAS EN recorridos (viaje con direccion y salida)
-- ------------------------------------------------------------
ALTER TABLE recorridos
    ADD COLUMN IF NOT EXISTS jornada_id             INTEGER      NULL,
    ADD COLUMN IF NOT EXISTS direccion              VARCHAR(10)  NULL,
    ADD COLUMN IF NOT EXISTS origen_parada_id       INTEGER      NULL,
    ADD COLUMN IF NOT EXISTS destino_parada_id      INTEGER      NULL,
    ADD COLUMN IF NOT EXISTS hora_programada_salida TIMESTAMPTZ  NULL,
    ADD COLUMN IF NOT EXISTS hora_inicio_real       TIMESTAMPTZ  NULL,
    ADD COLUMN IF NOT EXISTS hora_llegada_destino   TIMESTAMPTZ  NULL;

-- Todas nullable a proposito: los recorridos historicos (modelo viejo)
-- no tienen jornada, direccion ni salida programada, y se conservan
-- tal cual. El backend (Fase 2) exigira estos campos para los NUEVOS
-- viajes a nivel de aplicacion y de logica de transiciones.

COMMENT ON COLUMN recorridos.jornada_id             IS 'Jornada a la que pertenece el viaje (NULL en registros previos a la migracion 006)';
COMMENT ON COLUMN recorridos.direccion              IS 'ida = origen->extremo opuesto en orden ascendente de paradas; regreso = orden descendente';
COMMENT ON COLUMN recorridos.hora_programada_salida IS 'Hora ABSOLUTA de salida programada (fuente de verdad del cronometro chofer/estudiante)';
COMMENT ON COLUMN recorridos.hora_inicio_real       IS 'Momento real en que el viaje paso a en_ruta';
COMMENT ON COLUMN recorridos.hora_llegada_destino   IS 'Momento real en que el viaje paso a en_destino';

-- ------------------------------------------------------------
-- 5. CLAVES FORANEAS NUEVAS DE recorridos
-- ------------------------------------------------------------
DO $$
BEGIN
    -- RESTRICT: una jornada con viajes no puede borrarse.
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_recorridos_jornada') THEN
        ALTER TABLE recorridos
            ADD CONSTRAINT fk_recorridos_jornada
            FOREIGN KEY (jornada_id) REFERENCES jornadas(id)
            ON DELETE RESTRICT;
    END IF;

    -- SET NULL: si se elimina una parada, el viaje historico sobrevive
    -- (mismo criterio que unidades.ultima_parada_id en el schema base).
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_recorridos_origen_parada') THEN
        ALTER TABLE recorridos
            ADD CONSTRAINT fk_recorridos_origen_parada
            FOREIGN KEY (origen_parada_id) REFERENCES paradas(id)
            ON DELETE SET NULL;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_recorridos_destino_parada') THEN
        ALTER TABLE recorridos
            ADD CONSTRAINT fk_recorridos_destino_parada
            FOREIGN KEY (destino_parada_id) REFERENCES paradas(id)
            ON DELETE SET NULL;
    END IF;
END $$;

-- ------------------------------------------------------------
-- 6. MAQUINA DE ESTADOS DE recorridos (por fin con CHECK en BD)
--
--    esperando_salida -> en_ruta -> en_destino -> finalizado
--    cancelado: desde esperando_salida (salida cancelada).
--    'finalizado' ya existia; 'activo' fue normalizado en el paso 2.
-- ------------------------------------------------------------
ALTER TABLE recorridos
    ALTER COLUMN estado SET DEFAULT 'esperando_salida';

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_recorridos_estado') THEN
        ALTER TABLE recorridos
            ADD CONSTRAINT chk_recorridos_estado
            CHECK (estado IN ('esperando_salida', 'en_ruta', 'en_destino', 'finalizado', 'cancelado'));
    END IF;

    -- NULL permitido solo por los registros historicos previos a 006.
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_recorridos_direccion') THEN
        ALTER TABLE recorridos
            ADD CONSTRAINT chk_recorridos_direccion
            CHECK (direccion IS NULL OR direccion IN ('ida', 'regreso'));
    END IF;
END $$;

-- Regla de negocio en BD: a lo sumo UN viaje abierto por unidad
-- y UN viaje abierto por chofer (posible gracias al paso 2).
CREATE UNIQUE INDEX IF NOT EXISTS uq_recorridos_unidad_abierto
    ON recorridos (unidad_id)
    WHERE estado IN ('esperando_salida', 'en_ruta', 'en_destino');

CREATE UNIQUE INDEX IF NOT EXISTS uq_recorridos_chofer_abierto
    ON recorridos (chofer_uid)
    WHERE estado IN ('esperando_salida', 'en_ruta', 'en_destino');

-- Indices de consulta que faltaban desde la 003.
CREATE INDEX IF NOT EXISTS idx_recorridos_unidad_fecha
    ON recorridos (unidad_id, fecha_inicio DESC);

CREATE INDEX IF NOT EXISTS idx_recorridos_chofer_fecha
    ON recorridos (chofer_uid, fecha_inicio DESC);

CREATE INDEX IF NOT EXISTS idx_recorridos_jornada
    ON recorridos (jornada_id);

-- ------------------------------------------------------------
-- 7. historial_gps: asociar cada ping a su viaje
-- ------------------------------------------------------------
ALTER TABLE historial_gps
    ADD COLUMN IF NOT EXISTS recorrido_id INTEGER NULL;

DO $$
BEGIN
    -- SET NULL: borrar un recorrido no debe borrar la traza GPS.
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_historial_gps_recorrido') THEN
        ALTER TABLE historial_gps
            ADD CONSTRAINT fk_historial_gps_recorrido
            FOREIGN KEY (recorrido_id) REFERENCES recorridos(id)
            ON DELETE SET NULL;
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_historial_gps_recorrido
    ON historial_gps (recorrido_id);

-- Los pings historicos quedan con recorrido_id = NULL: no existe
-- forma confiable de atribuirlos retroactivamente a un viaje
-- (regla del proyecto: no inventar datos). Los nuevos pings llegaran
-- con su recorrido_id desde el backend (Fase 2).

-- ------------------------------------------------------------
-- 8. CHECK que faltaba en unidades.incidente_tipo (deuda de la 005)
--    La lista es la misma que valida el backend (chofer.servicio.js).
-- ------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_unidades_incidente_tipo') THEN
        ALTER TABLE unidades
            ADD CONSTRAINT chk_unidades_incidente_tipo
            CHECK (incidente_tipo IS NULL OR incidente_tipo IN ('averia', 'trafico', 'bloqueo', 'otro'));
    END IF;
END $$;

-- ------------------------------------------------------------
-- NOTA sobre unidades.espera_parada_id / espera_sale_en (004):
-- NO se tocan en esta migracion. Quedan como mecanismo legado que
-- el backend seguira leyendo durante la transicion (compatibilidad
-- con las apps actuales). La salida programada de los viajes nuevos
-- vive en recorridos.hora_programada_salida. Cuando la Fase 2 este
-- desplegada y verificada, una migracion posterior las eliminara.
-- ------------------------------------------------------------

COMMIT;
