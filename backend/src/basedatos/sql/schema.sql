BEGIN;


-- =========================================================
-- RUTA DURANGO
-- ESQUEMA PRINCIPAL DE BASE DE DATOS
-- PostgreSQL
-- =========================================================


-- =========================================================
-- 1. ELIMINAR TABLAS EXISTENTES
-- =========================================================
-- El orden importa debido a las llaves foráneas.
-- Primero se eliminan las tablas dependientes.

DROP TABLE IF EXISTS historial_gps;
DROP TABLE IF EXISTS unidades;
DROP TABLE IF EXISTS usuarios;
DROP TABLE IF EXISTS paradas;
DROP TABLE IF EXISTS rutas;


-- =========================================================
-- 2. TABLA: RUTAS
-- =========================================================

CREATE TABLE rutas (
    id SERIAL PRIMARY KEY,

    nombre VARCHAR(100) NOT NULL,

    color VARCHAR(20) NOT NULL,

    CONSTRAINT chk_rutas_nombre
        CHECK (
            LENGTH(TRIM(nombre)) > 0
        ),

    CONSTRAINT chk_rutas_color
        CHECK (
            LENGTH(TRIM(color)) > 0
        )
);


-- =========================================================
-- 3. TABLA: PARADAS
-- =========================================================

CREATE TABLE paradas (
    id SERIAL PRIMARY KEY,

    ruta_id INTEGER NOT NULL,

    nombre VARCHAR(150) NOT NULL,

    direccion TEXT NOT NULL,

    plus_code VARCHAR(50),

    orden INTEGER NOT NULL,

    latitud DECIMAL(10, 8),

    longitud DECIMAL(11, 8),

    CONSTRAINT fk_paradas_ruta
        FOREIGN KEY (ruta_id)
        REFERENCES rutas(id)
        ON DELETE CASCADE,

    CONSTRAINT uq_paradas_ruta_orden
        UNIQUE (
            ruta_id,
            orden
        ),

    CONSTRAINT chk_paradas_nombre
        CHECK (
            LENGTH(TRIM(nombre)) > 0
        ),

    CONSTRAINT chk_paradas_direccion
        CHECK (
            LENGTH(TRIM(direccion)) > 0
        ),

    CONSTRAINT chk_paradas_orden
        CHECK (
            orden > 0
        ),

    CONSTRAINT chk_paradas_latitud
        CHECK (
            latitud IS NULL
            OR latitud BETWEEN -90 AND 90
        ),

    CONSTRAINT chk_paradas_longitud
        CHECK (
            longitud IS NULL
            OR longitud BETWEEN -180 AND 180
        )
);


-- =========================================================
-- 4. TABLA: UNIDADES
-- =========================================================

CREATE TABLE unidades (
    id SERIAL PRIMARY KEY,

    ruta_id INTEGER NOT NULL,

    nombre VARCHAR(100) NOT NULL,

    latitud DECIMAL(10, 8),

    longitud DECIMAL(11, 8),

    estado VARCHAR(50)
        NOT NULL
        DEFAULT 'en_servicio',

    ultima_parada_id INTEGER,

    CONSTRAINT fk_unidades_ruta
        FOREIGN KEY (ruta_id)
        REFERENCES rutas(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_unidades_ultima_parada
        FOREIGN KEY (ultima_parada_id)
        REFERENCES paradas(id)
        ON DELETE SET NULL,

    CONSTRAINT chk_unidades_nombre
        CHECK (
            LENGTH(TRIM(nombre)) > 0
        ),

    CONSTRAINT chk_unidades_latitud
        CHECK (
            latitud IS NULL
            OR latitud BETWEEN -90 AND 90
        ),

    CONSTRAINT chk_unidades_longitud
        CHECK (
            longitud IS NULL
            OR longitud BETWEEN -180 AND 180
        ),

    CONSTRAINT chk_unidades_estado
        CHECK (
            estado IN (
                'en_servicio',
                'fuera_servicio',
                'mantenimiento'
            )
        )
);


-- =========================================================
-- 5. TABLA: USUARIOS
-- =========================================================

CREATE TABLE usuarios (
    firebase_uid VARCHAR(150) PRIMARY KEY,

    nombre VARCHAR(150),

    correo VARCHAR(150)
        UNIQUE
        NOT NULL,

    tipo_usuario VARCHAR(50)
        NOT NULL
        DEFAULT 'estudiante',

    ruta_favorita_id INTEGER,

    fecha_creacion TIMESTAMP
        NOT NULL
        DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_usuarios_ruta_favorita
        FOREIGN KEY (ruta_favorita_id)
        REFERENCES rutas(id)
        ON DELETE SET NULL,

    CONSTRAINT chk_usuarios_correo
        CHECK (
            LENGTH(TRIM(correo)) > 0
        ),

    CONSTRAINT chk_usuarios_tipo
        CHECK (
            tipo_usuario IN (
                'estudiante',
                'general',
                'adulto_mayor'
            )
        )
);


-- =========================================================
-- 6. ÍNDICES
-- =========================================================
-- PostgreSQL crea automáticamente índices para:
-- PRIMARY KEY
-- UNIQUE
--
-- Las llaves foráneas no siempre reciben un índice
-- automáticamente, por eso se crean los siguientes.


CREATE INDEX idx_paradas_ruta_id
    ON paradas(ruta_id);


CREATE INDEX idx_unidades_ruta_id
    ON unidades(ruta_id);


CREATE INDEX idx_unidades_ultima_parada_id
    ON unidades(ultima_parada_id);


CREATE INDEX idx_usuarios_ruta_favorita_id
    ON usuarios(ruta_favorita_id);


-- =========================================================
-- 7. DATOS INICIALES: RUTAS
-- =========================================================

INSERT INTO rutas (
    nombre,
    color
)
VALUES (
    'Ruta Azul - McDonalds UTD/UPD',
    '#378ADD'
);


-- =========================================================
-- 8. DATOS INICIALES: PARADAS
-- RUTA AZUL - MCDONALDS UTD/UPD
-- =========================================================

INSERT INTO paradas (
    ruta_id,
    nombre,
    direccion,
    plus_code,
    orden,
    latitud,
    longitud
)
VALUES
(
    1,
    'McDonalds Barrilito',
    'Blvd. Felipe Pescador 1900, 34000 Durango, Dgo.',
    '29M5+3X Durango',
    1,
    24.03274505,
    -104.64011606
),
(
    1,
    'Parque Nazas',
    'Calle Nazas s/n, Burócrata, 34000 Durango, Dgo.',
    '29G3+FH Durango',
    2,
    24.02639983,
    -104.64601420
),
(
    1,
    'Chedraui Nazas',
    'Calle Nazas 612, Hipódromo, 34260 Durango, Dgo.',
    '29C3+3Q Durango',
    3,
    24.02045207,
    -104.64560542
),
(
    1,
    'Gasolinera Pemex',
    'Blvd. Dolores del Río 515, Valle del Guadiana, 34166 Durango, Dgo.',
    '2983+9V Durango',
    4,
    24.01606488,
    -104.64534469
),
(
    1,
    'Oxxo Nazas',
    'Av. Nazas, Teresa de Calcuta 300 Esquina, Universal, 34165 Durango, Dgo.',
    '2974+82 Durango',
    5,
    24.01351828,
    -104.64498042
),
(
    1,
    'Maquila Carhartt',
    'Calle Nazas 103, Santa Teresa, 34166 Durango, Dgo.',
    '2944+5C Durango',
    6,
    24.00555509,
    -104.64433447
),
(
    1,
    'Oxxo Colegio del Real',
    'Prolongacion Calle Nazas, Siete Leguas 147 Esquina, Valle del Mezquital, 34162 Durango, Dgo.',
    '2924+VH Durango',
    7,
    -- Coordenada corregida con el track GPS real de la prueba de
    -- campo 2026-08-09 (la anterior quedaba a 127 m de la vialidad
    -- y la parada nunca se detectaba; radio de llegada = 75 m).
    24.00296419,
    -104.64249783
),
(
    1,
    'Colegio Rex',
    'Calle Nazas 1300, Santa Teresa, 34166 Durango, Dgo.',
    'X9X6+P2 Durango',
    8,
    23.99959509,
    -104.64000482
),
(
    1,
    'Oxxo Mezquital',
    'Carr Durango - El Mezquital 513, Av Nuevo Durango, 34162 Durango, Dgo.',
    'X9W6+FH Durango',
    9,
    23.99636391,
    -104.63848740
),
(
    1,
    'Universidad Tecnologica de Durango',
    'Durango - Mezquital, 34308 Gabino Santillán, Dgo.',
    'X9RJ+2X Gabino Santillán',
    10,
    23.99027812,
    -104.61764833
),
(
    1,
    'Universidad Pedagogica de Durango',
    'Carretera al Mezquital Km 4.2',
    'X9RJ+84 Durango',
    11,
    23.99104773,
    -104.61970896
);


-- =========================================================
-- 9. DATOS INICIALES: UNIDADES
-- =========================================================
-- La unidad inicia en McDonalds Barrilito.
-- La parada con ID 1 se registra como la última parada
-- alcanzada al iniciar el recorrido.

INSERT INTO unidades (
    ruta_id,
    nombre,
    latitud,
    longitud,
    estado,
    ultima_parada_id
)
VALUES (
    1,
    'Ruta Azul 01',
    24.03274505,
    -104.64011606,
    'en_servicio',
    1
);


COMMIT;