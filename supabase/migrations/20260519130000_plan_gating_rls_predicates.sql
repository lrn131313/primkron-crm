-- Plan tier gating — append `AND dealership_has_feature(...)` to existing
-- RLS policies on the 33 gated module tables.
--
-- The predicate is wrapped in (SELECT ...) so Postgres hoists it to
-- InitPlan (one evaluation per query, not per row — same PERF-1 pattern).
--
-- Idempotent on re-run (skips policies whose expression already contains
-- the literal 'dealership_has_feature').
--
-- Spec: docs/superpowers/specs/2026-05-18-plan-tier-gating-design.md
-- Plan: docs/superpowers/plans/2026-05-19-plan-tier-gating.md (Slice 5)

DO $$
DECLARE
  r record;
  q text;
  w text;
  has_q boolean;
  has_w boolean;
  table_feature text;
  module_map jsonb := jsonb_build_object(
    -- module.tasks
    'tasks',                   'module.tasks',
    'task_attachments',        'module.tasks',
    'task_history',            'module.tasks',
    'task_notes',              'module.tasks',
    'task_templates',          'module.tasks',
    -- module.test_drive
    'test_drives',             'module.test_drive',
    'test_drive_incidents',    'module.test_drive',
    'test_drive_notes',        'module.test_drive',
    'incident_attachments',    'module.test_drive',
    -- module.documents
    'contracts',               'module.documents',
    'contract_attachments',    'module.documents',
    'contract_clauses',        'module.documents',
    'contract_notes',          'module.documents',
    'contract_party_snapshots','module.documents',
    -- module.messages
    'team_channels',           'module.messages',
    'team_channel_members',    'module.messages',
    'team_messages',           'module.messages',
    'team_message_mentions',   'module.messages',
    -- module.sales
    'sales',                   'module.sales',
    'sale_notes',              'module.sales',
    'sale_payments',           'module.sales',
    'sale_status_transitions', 'module.sales',
    'sale_documents',          'module.sales',
    -- module.service
    'service_orders',          'module.service',
    'service_notes',           'module.service',
    'service_photos',          'module.service',
    'service_documents',       'module.service',
    -- module.invoices
    'invoices',                'module.invoices',
    'invoice_notes',           'module.invoices',
    'invoice_series',          'module.invoices',
    'received_invoices',       'module.invoices',
    'intrastat_reports',       'module.invoices',
    -- module.automations
    'automation_rules',        'module.automations'
  );
BEGIN
  FOR r IN
    SELECT pol.polname,
           c.relname AS tbl,
           pol.polrelid,
           pol.polqual,
           pol.polwithcheck
      FROM pg_policy pol
      JOIN pg_class c ON c.oid = pol.polrelid
     WHERE c.relnamespace = 'public'::regnamespace
       AND c.relname = ANY(ARRAY(SELECT jsonb_object_keys(module_map)))
  LOOP
    table_feature := module_map ->> r.tbl;
    IF table_feature IS NULL THEN CONTINUE; END IF;

    has_q := r.polqual IS NOT NULL;
    has_w := r.polwithcheck IS NOT NULL;

    IF has_q THEN
      q := pg_get_expr(r.polqual, r.polrelid);
      IF q !~* 'dealership_has_feature' THEN
        q := '(' || q || ') AND (SELECT public.dealership_has_feature('
             || quote_ident(r.tbl) || '.dealership_id, '
             || quote_literal(table_feature) || '))';
      END IF;
    END IF;

    IF has_w THEN
      w := pg_get_expr(r.polwithcheck, r.polrelid);
      IF w !~* 'dealership_has_feature' THEN
        w := '(' || w || ') AND (SELECT public.dealership_has_feature('
             || quote_ident(r.tbl) || '.dealership_id, '
             || quote_literal(table_feature) || '))';
      END IF;
    END IF;

    IF has_q AND has_w THEN
      EXECUTE format('ALTER POLICY %I ON public.%I USING (%s) WITH CHECK (%s)',
                     r.polname, r.tbl, q, w);
    ELSIF has_q THEN
      EXECUTE format('ALTER POLICY %I ON public.%I USING (%s)',
                     r.polname, r.tbl, q);
    ELSIF has_w THEN
      EXECUTE format('ALTER POLICY %I ON public.%I WITH CHECK (%s)',
                     r.polname, r.tbl, w);
    END IF;
  END LOOP;
END $$;
