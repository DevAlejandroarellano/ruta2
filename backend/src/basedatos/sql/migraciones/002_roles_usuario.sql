BEGIN;

-- Agrega rol de permisos del usuario.
-- Ojo: tipo_usuario se usa para tarifa.
-- rol_usuario se usa para permisos del sistema.
ALTER TABLE usuarios
ADD COLUMN IF NOT EXISTS rol_usuario VARCHAR(30) DEFAULT 'estudiante';

UPDATE usuarios
SET rol_usuario = 'estudiante'
WHERE rol_usuario IS NULL;

ALTER TABLE usuarios
ALTER COLUMN rol_usuario SET NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_usuarios_rol_usuario'
    ) THEN
        ALTER TABLE usuarios
        ADD CONSTRAINT chk_usuarios_rol_usuario
            CHECK (rol_usuario IN ('estudiante', 'chofer', 'admin'));
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_usuarios_rol_usuario
    ON usuarios(rol_usuario);

COMMIT;