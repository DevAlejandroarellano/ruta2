-- =========================================================
-- 004_espera_parada.sql
--
-- Temporizador de salida: cuando el chofer está esperando en
-- una parada, guarda en qué parada está y a qué hora saldrá.
-- Los estudiantes ven "En [parada], sale en X min".
-- =========================================================

ALTER TABLE unidades
    ADD COLUMN IF NOT EXISTS espera_parada_id INTEGER NULL,
    ADD COLUMN IF NOT EXISTS espera_sale_en TIMESTAMP NULL;


-- Llave foránea a paradas (solo si no existe todavía)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM information_schema.table_constraints
        WHERE constraint_name = 'fk_unidades_espera_parada'
    ) THEN
        ALTER TABLE unidades
            ADD CONSTRAINT fk_unidades_espera_parada
            FOREIGN KEY (espera_parada_id)
            REFERENCES paradas(id)
            ON DELETE SET NULL;
    END IF;
END $$;
