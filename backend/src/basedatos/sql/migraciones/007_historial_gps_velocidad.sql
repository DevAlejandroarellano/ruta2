-- ============================================================
-- Migracion 007: velocidad y rumbo en historial_gps
-- ============================================================
-- Requerida por la Fase 2.11: cada ping GPS debe poder guardar
-- velocidad y rumbo cuando el dispositivo los reporta.
-- Aditiva, transaccional e idempotente. No modifica datos.
-- ============================================================

BEGIN;

ALTER TABLE historial_gps
    ADD COLUMN IF NOT EXISTS velocidad_kmh NUMERIC(6, 2) NULL,
    ADD COLUMN IF NOT EXISTS rumbo_grados  NUMERIC(6, 2) NULL;

COMMENT ON COLUMN historial_gps.velocidad_kmh IS 'Velocidad reportada por el GPS del dispositivo (km/h), NULL si no disponible';
COMMENT ON COLUMN historial_gps.rumbo_grados  IS 'Rumbo reportado por el GPS (0-360 grados), NULL si no disponible';

COMMIT;
