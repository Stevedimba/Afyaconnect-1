-- One-time deduplication of public.inventory across all facilities + unique constraint on (facility_id, batch_number)
-- Keeps the oldest row (created_at ASC, id ASC) for each (facility_id, batch_number) pair,
-- deleting duplicate rows such as duplicate Westlands Amoxil BATCH-2026-888 entries.

DO $$
BEGIN
  IF to_regclass('public.inventory') IS NOT NULL THEN
    -- Normalize surrounding whitespace on batch_number before deduping
    UPDATE public.inventory
    SET batch_number = TRIM(batch_number)
    WHERE batch_number IS NOT NULL
      AND batch_number <> TRIM(batch_number);

    -- Delete duplicate rows across all facilities by (facility_id, LOWER(TRIM(batch_number))), keeping the oldest row
    WITH ranked AS (
      SELECT
        id,
        ROW_NUMBER() OVER (
          PARTITION BY facility_id, LOWER(TRIM(batch_number))
          ORDER BY created_at ASC NULLS LAST, id ASC
        ) AS rn
      FROM public.inventory
      WHERE batch_number IS NOT NULL AND TRIM(batch_number) <> ''
    )
    DELETE FROM public.inventory
    WHERE id IN (
      SELECT id FROM ranked WHERE rn > 1
    );

    -- Enforce unique constraint on (facility_id, batch_number)
    IF NOT EXISTS (
      SELECT 1
      FROM pg_constraint
      WHERE conname = 'uq_inventory_facility_batch'
        AND conrelid = 'public.inventory'::regclass
    ) THEN
      ALTER TABLE public.inventory
        ADD CONSTRAINT uq_inventory_facility_batch UNIQUE (facility_id, batch_number);
    END IF;

    -- Case-insensitive trimmed guard index to prevent case/whitespace batch duplicates
    CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_facility_batch_ci
      ON public.inventory (facility_id, LOWER(TRIM(batch_number)));
  END IF;
END $$;
