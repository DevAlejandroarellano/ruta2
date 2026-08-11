-- ============================================================
-- ROLLBACK de la migracion 006 (usar SOLO si se decide revertir
-- despues de un COMMIT exitoso; si la 006 falla a mitad, PostgreSQL
-- revierte solo y este archivo NO es necesario).
--
-- Limitaciones (documentadas, no destructivas):
--   * chofer_uid se queda en VARCHAR(150): revertir a 128 podria
--     truncar datos; 150 es compatible con todo el codigo.
--   * fecha_inicio/fecha_fin se quedan en TIMESTAMPTZ: representa
--     los mismos instantes; revertir no aporta nada y puede
--     reintroducir ambiguedad de zona horaria.
--   * Los recorridos legados cerrados en el paso 2 ('activo' ->
--     'finalizado') NO se reabren: eran huerfanos sin hora de fin
--     real y reabrirlos recrearia datos invalidos.
-- ============================================================

BEGIN;

-- historial_gps
ALTER TABLE historial_gps DROP CONSTRAINT IF EXISTS fk_historial_gps_recorrido;
DROP INDEX IF EXISTS idx_historial_gps_recorrido;
ALTER TABLE historial_gps DROP COLUMN IF EXISTS recorrido_id;

-- unidades
ALTER TABLE unidades DROP CONSTRAINT IF EXISTS chk_unidades_incidente_tipo;

-- recorridos: indices
DROP INDEX IF EXISTS uq_recorridos_unidad_abierto;
DROP INDEX IF EXISTS uq_recorridos_chofer_abierto;
DROP INDEX IF EXISTS idx_recorridos_unidad_fecha;
DROP INDEX IF EXISTS idx_recorridos_chofer_fecha;
DROP INDEX IF EXISTS idx_recorridos_jornada;

-- recorridos: constraints y default
ALTER TABLE recorridos DROP CONSTRAINT IF EXISTS chk_recorridos_estado;
ALTER TABLE recorridos DROP CONSTRAINT IF EXISTS chk_recorridos_direccion;
ALTER TABLE recorridos DROP CONSTRAINT IF EXISTS fk_recorridos_jornada;
ALTER TABLE recorridos DROP CONSTRAINT IF EXISTS fk_recorridos_origen_parada;
ALTER TABLE recorridos DROP CONSTRAINT IF EXISTS fk_recorridos_destino_parada;
ALTER TABLE recorridos DROP CONSTRAINT IF EXISTS fk_recorridos_chofer;
ALTER TABLE recorridos ALTER COLUMN estado SET DEFAULT 'activo';

-- recorridos: columnas nuevas
ALTER TABLE recorridos
    DROP COLUMN IF EXISTS jornada_id,
    DROP COLUMN IF EXISTS direccion,
    DROP COLUMN IF EXISTS origen_parada_id,
    DROP COLUMN IF EXISTS destino_parada_id,
    DROP COLUMN IF EXISTS hora_programada_salida,
    DROP COLUMN IF EXISTS hora_inicio_real,
    DROP COLUMN IF EXISTS hora_llegada_destino;

-- jornadas (al final: recorridos.jornada_id ya no existe)
DROP TABLE IF EXISTS jornadas;

COMMIT;
