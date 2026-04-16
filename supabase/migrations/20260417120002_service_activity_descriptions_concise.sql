-- Rename legacy Service activity descriptions from "Service status: <label>" to
-- "Serviciu actualizat: <label>" for parity with Task/Customer verb style.
-- Introduced in 2026-04-17 after user feedback on activity copy.

UPDATE public.activity_log
SET description = 'Serviciu actualizat: Programat'
WHERE entity_type = 'service_orders'
  AND action_type = 'service_status_changed'
  AND description = 'Service status: Programat';

UPDATE public.activity_log
SET description = 'Serviciu actualizat: În service'
WHERE entity_type = 'service_orders'
  AND action_type = 'service_status_changed'
  AND description = 'Service status: În service';

UPDATE public.activity_log
SET description = 'Serviciu actualizat: Finalizat'
WHERE entity_type = 'service_orders'
  AND action_type = 'service_status_changed'
  AND description = 'Service status: Finalizat';

UPDATE public.activity_log
SET description = 'Serviciu actualizat: Anulat'
WHERE entity_type = 'service_orders'
  AND action_type = 'service_status_changed'
  AND description = 'Service status: Anulat';

-- Catch any stragglers with non-canonical casing (e.g. "În Service" with capital S)
UPDATE public.activity_log
SET description = 'Serviciu actualizat: ' ||
  CASE lower(regexp_replace(description, '^Service status: ', ''))
    WHEN 'programat'  THEN 'Programat'
    WHEN 'în service' THEN 'În service'
    WHEN 'finalizat'  THEN 'Finalizat'
    WHEN 'anulat'     THEN 'Anulat'
    ELSE regexp_replace(description, '^Service status: ', '')
  END
WHERE entity_type = 'service_orders'
  AND action_type = 'service_status_changed'
  AND description LIKE 'Service status: %';
