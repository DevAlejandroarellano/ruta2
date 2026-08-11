CREATE TABLE recorridos (
    id SERIAL PRIMARY KEY,

    unidad_id INTEGER NOT NULL,

    chofer_uid VARCHAR(128) NOT NULL,

    fecha_inicio TIMESTAMP NOT NULL DEFAULT NOW(),

    fecha_fin TIMESTAMP NULL,

    estado VARCHAR(20) NOT NULL DEFAULT 'activo',

    CONSTRAINT fk_recorrido_unidad
        FOREIGN KEY (unidad_id)
        REFERENCES unidades(id)
        ON DELETE CASCADE
);