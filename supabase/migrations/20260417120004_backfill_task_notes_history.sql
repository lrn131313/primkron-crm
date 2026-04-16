-- Backfill task_history entries for notes that existed before trigger_log_task_note_insert
-- was installed (migration 20260417120003). Without this, legacy notes don't show in the
-- per-task Activity feed even though they exist in task_notes.

INSERT INTO public.task_history (task_id, dealership_id, changed_by, action, description, created_at)
SELECT
  tn.task_id,
  tn.dealership_id,
  tn.created_by,
  'note_created',
  'Notă adăugată: ' ||
    CASE WHEN length(tn.content) > 40 THEN substr(tn.content, 1, 40) || '…' ELSE tn.content END,
  tn.created_at
FROM public.task_notes tn
WHERE NOT EXISTS (
  SELECT 1 FROM public.task_history th
  WHERE th.task_id = tn.task_id
    AND th.action = 'note_created'
    AND th.created_at = tn.created_at
);
