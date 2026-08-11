-- =========================================================
-- 005_incidente.sql
--
-- Reporte de incidente del chofer (avería, tráfico, bloqueo…).
-- Se muestra a los estudiantes para avisar de retrasos.
-- =========================================================

ALTER TABLE unidades
    ADD COLUMN IF NOT EXISTS incidente_tipo VARCHAR(30) NULL,
    ADD COLUMN IF NOT EXISTS incidente_mensaje VARCHAR(200) NULL,
    ADD COLUMN IF NOT EXISTS incidente_en TIMESTAMP NULL;
