-- Normalize historical activity_log status-change descriptions to the
-- `<Modul> status: <Label>` canonical format. Code already emits the new
-- format going forward (see feedback_clone_invariants + DESIGN-SYSTEM.md
-- §2.2.0.3). This migration rewrites legacy arrow-format rows.

-- 1) Service: "Service: status → <value>" → "Service status: <Label>"
UPDATE activity_log SET description = 'Service status: Programat'
  WHERE action_type = 'service_status_changed' AND description = 'Service: status → scheduled';
UPDATE activity_log SET description = 'Service status: În service'
  WHERE action_type = 'service_status_changed' AND description = 'Service: status → in_service';
UPDATE activity_log SET description = 'Service status: Finalizat'
  WHERE action_type = 'service_status_changed' AND description = 'Service: status → completed';
UPDATE activity_log SET description = 'Service status: Anulat'
  WHERE action_type = 'service_status_changed' AND description = 'Service: status → cancelled';

-- 2) Cars: "Status: <From> → <To>" → "Inventar status: <To>"
--    Historical labels vary ("Conformizare" vs "În conformizare", "sold_pending"
--    aliased, etc.). We keep the 5 canonical labels and map aliases to them.
UPDATE activity_log
SET description = 'Inventar status: ' ||
  CASE
    WHEN split_part(description, ' → ', 2) IN ('Conformizare', 'În conformizare') THEN 'Conformizare'
    WHEN split_part(description, ' → ', 2) = 'sold_pending' THEN 'Vândut'
    ELSE split_part(description, ' → ', 2)
  END
WHERE action_type = 'car_status_changed'
  AND description LIKE 'Status: %→%';

-- 3) Pipeline: "Deal: <from> → <to>" → "Lead status: <Label>"
UPDATE activity_log
SET description = 'Lead status: ' ||
  CASE lower(split_part(description, ' → ', 2))
    WHEN 'interesat' THEN 'Interesat'
    WHEN 'contactat' THEN 'Contactat'
    WHEN 'oferta_trimisa' THEN 'Ofertă trimisă'
    WHEN 'ofertă trimisă' THEN 'Ofertă trimisă'
    WHEN 'negociere' THEN 'Negociere'
    WHEN 'castigat' THEN 'Câștigat'
    WHEN 'câștigat' THEN 'Câștigat'
    WHEN 'pierdut' THEN 'Pierdut'
    ELSE split_part(description, ' → ', 2)
  END
WHERE action_type = 'deal_stage_changed'
  AND description LIKE 'Deal: %→%';

-- 4) Sales: "Status vânzare schimbat: <from> → <to>" → "Vânzare status: <to>"
UPDATE activity_log
SET description = 'Vânzare status: ' || split_part(description, ' → ', 2)
WHERE action_type = 'status_change'
  AND description LIKE 'Status vânzare schimbat: %→%';

-- Loose sale entries without the prefix (e.g. "Anulat → Neprezentat")
UPDATE activity_log
SET description = 'Vânzare status: ' || split_part(description, ' → ', 2)
WHERE action_type = 'status_change'
  AND description LIKE '%→%'
  AND description NOT LIKE 'Vânzare status:%';

-- 5) Tasks: "Status schimbat: <from> → <to>" → "Sarcină status: <Label>"
UPDATE activity_log
SET description = 'Sarcină status: ' ||
  CASE lower(split_part(description, ' → ', 2))
    WHEN 'pending' THEN 'În așteptare'
    WHEN 'in_progress' THEN 'În lucru'
    WHEN 'completed' THEN 'Finalizat'
    WHEN 'cancelled' THEN 'Anulat'
    ELSE split_part(description, ' → ', 2)
  END
WHERE action_type IN ('task_updated', 'task_completed')
  AND description LIKE 'Status schimbat: %→%';

-- 6) Contracts: "Status schimbat → <Label>: <number>" → "Contract status: <Label>"
UPDATE activity_log
SET description = 'Contract status: ' ||
  split_part(split_part(description, ' → ', 2), ':', 1)
WHERE action_type = 'contract_updated'
  AND description LIKE 'Status schimbat →%';
