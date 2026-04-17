-- Rename legacy Sale activity descriptions from "Vânzare status: <label>" to
-- "Vânzare actualizată: <label>" for parity with Customer/Task/Service copy
-- per INV-39. The "Vânzare creată — status: X" lines in useSales.ts stay as-is
-- (creation event, not a status change).

UPDATE public.activity_log
SET description = 'Vânzare actualizată: ' || substring(description from 'Vânzare status: (.+)$')
WHERE entity_type = 'sale'
  AND action_type = 'status_change'
  AND description LIKE 'Vânzare status: %';
