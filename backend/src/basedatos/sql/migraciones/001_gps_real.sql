BEGIN;

-- Agrega fecha de la última ubicación recibida
ALTER TABLE unidades
ADD COLUMN IF NOT EXISTS ultima_actualizacion_gps TIMESTAMP;

-- Agrega precisión reportada por el GPS del celular
ALTER TABLE unidades
ADD COLUMN IF NOT EXISTS precision_gps_metros NUMERIC(10,2);

-- Indica si la ubicación viene del simulador o del GPS real
ALTER TABLE unidades
ADD COLUMN IF NOT EXISTS fuente_gps VARCHAR(30) DEFAULT 'simulador';

-- Relaciona una unidad con un chofer registrado en Firebase
ALTER TABLE unidades
ADD COLUMN IF NOT EXISTS chofer_uid VARCHAR(150);

-- Llave foránea hacia usuarios
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_unidades_chofer'
    ) THEN
        ALTER TABLE unidades
        ADD CONSTRAINT fk_unidades_chofer
            FOREIGN KEY (chofer_uid)
            REFERENCES usuarios(firebase_uid)
            ON DELETE SET NULL;
    END IF;
END
$$;

-- Valida que la fuente del GPS solo pueda ser simulador o real
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_unidades_fuente_gps'
    ) THEN
        ALTER TABLE unidades
        ADD CONSTRAINT chk_unidades_fuente_gps
            CHECK (fuente_gps IN ('simulador', 'real'));
    END IF;
END
$$;

-- Historial de ubicaciones recibidas
CREATE TABLE IF NOT EXISTS historial_gps (
    id SERIAL PRIMARY KEY,
    unidad_id INTEGER NOT NULL,
    firebase_uid VARCHAR(150),
    latitud NUMERIC(12,8) NOT NULL,
    longitud NUMERIC(12,8) NOT NULL,
    precision_metros NUMERIC(10,2),
    fuente_gps VARCHAR(30) NOT NULL DEFAULT 'real',
    fecha_registro TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_historial_gps_unidad
        FOREIGN KEY (unidad_id)
        REFERENCES unidades(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_historial_gps_usuario
        FOREIGN KEY (firebase_uid)
        REFERENCES usuarios(firebase_uid)
        ON DELETE SET NULL,

    CONSTRAINT chk_historial_gps_latitud
        CHECK (latitud BETWEEN -90 AND 90),

    CONSTRAINT chk_historial_gps_longitud
        CHECK (longitud BETWEEN -180 AND 180),

    CONSTRAINT chk_historial_gps_fuente
        CHECK (fuente_gps IN ('simulador', 'real'))
);

-- Índices para mejorar consultas
CREATE INDEX IF NOT EXISTS idx_historial_gps_unidad_id
    ON historial_gps(unidad_id);

CREATE INDEX IF NOT EXISTS idx_historial_gps_fecha
    ON historial_gps(fecha_registro);

CREATE INDEX IF NOT EXISTS idx_unidades_chofer_uid
    ON unidades(chofer_uid);

CREATE INDEX IF NOT EXISTS idx_unidades_ultima_actualizacion_gps
    ON unidades(ultima_actualizacion_gps);

-- Deja la unidad actual preparada
UPDATE unidades
SET 
    fuente_gps = 'simulador',
    ultima_actualizacion_gps = COALESCE(ultima_actualizacion_gps, CURRENT_TIMESTAMP)
WHERE id = 1;

COMMIT;