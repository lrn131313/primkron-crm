-- Normalize existing Cars activity_log descriptions to the gold-standard copy
-- (INV-39 parity with Customer / Tasks / Service / Sales).
--
-- 1) Status change: "Inventar status: X" → "Mașină actualizată: X"
-- 2) Note events: "Observație adăugată/editată/ștearsă" → "Notă ..."

UPDATE public.activity_log
SET description = 'Mașină actualizată: ' || substring(description FROM 'Inventar status:\s*(.*)$')
WHERE action_type = 'car_status_changed'
  AND description LIKE 'Inventar status:%';

UPDATE public.activity_log
SET description = 'Notă adăugată:' || substring(description FROM 'Observație adăugată:(.*)$')
WHERE action_type = 'note_created'
  AND entity_type = 'cars'
  AND description LIKE 'Observație adăugată:%';

UPDATE public.activity_log
SET description = 'Notă editată'
WHERE action_type = 'note_updated'
  AND entity_type = 'cars'
  AND description = 'Observație editată';

UPDATE public.activity_log
SET description = 'Notă ștearsă'
WHERE action_type = 'note_deleted'
  AND entity_type = 'cars'
  AND description = 'Observație ștearsă';
