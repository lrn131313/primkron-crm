-- 🟥 Sarcina de pe o VÂNZARE dispărea în tăcere, ca şi cele de pe mașină/client.
--
-- ## Ce se vedea
--
-- Ştergeai o vânzare şi sarcinile ei plecau cu ea. Fără întrebare, fără urmă.
-- Măsurat 22 aug 2026, în tranzacţie dată înapoi: o sarcină FINALIZATĂ, legată
-- de o vânzare, a devenit 0 rânduri imediat după ştergerea vânzării.
--
-- ## De ce se schimbă acum
--
-- Ownerul a spus regula pe 21 aug, despre mașină şi client:
--
--   „Nimic nu dispare, chiar dacă e finalizată sau anulată. NU poţi face asta,
--    nu e logic să ştergi că rămâne task-ul în aer chiar dacă e finalizat."
--   „Sarcina poate fi ştearsă doar. Dacă vrei să ştergi o mașină sau client,
--    ştergi sarcina de pe ele."
--
-- Migrarea `20260822015302` a pus regula pe cele două chei despre care s-a
-- vorbit, şi a lăsat scris pe faţă că `tasks.related_sale_id` a rămas
-- `CASCADE`. Motivul regulii („rămâne task-ul în aer") e acelaşi cuvânt cu
-- cuvânt şi aici — vânzarea nu e altfel decât mașina. 4 sarcini măsurate pe
-- vânzări (2 în lucru, 2 finalizate) ar fi plecat tăcut.
--
-- ⚠️ Extindere făcută de mine pe principiul spus de owner, nu o hotărâre nouă
-- cerută de el. E scrisă aici ca să se poată întoarce dintr-o singură comandă
-- dacă vânzarea chiar trebuie să se poarte altfel.
--
-- ## Ce se schimbă
--
--   1. `tasks_related_sale_id_fkey` → `on delete restrict`
--   2. `get_sale_delete_blockers` capătă ramura de sarcini, TOATE stările
--   3. `get_sale_delete_impact` NU mai numără sarcinile: ce OPREŞTE ştergerea
--      n-are voie să apară şi în fereastra „ce se pierde", că ar zice deopotrivă
--      „se şterge" şi „nu te las". (Lecţia din `20260822013108`.)

alter table public.tasks drop constraint if exists tasks_related_sale_id_fkey;
alter table public.tasks add constraint tasks_related_sale_id_fkey
  foreign key (related_sale_id) references public.sales(id) on delete restrict;

CREATE OR REPLACE FUNCTION public.get_sale_delete_blockers(p_sale_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_dealership_id UUID;
  v_sale_dealership UUID;
  v_blockers JSONB;
  v_contract_id UUID;
  v_payments_count INT;
BEGIN
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id, contract_id INTO v_sale_dealership, v_contract_id
  FROM public.sales WHERE id = p_sale_id;
  IF v_sale_dealership IS NULL OR v_sale_dealership <> v_dealership_id THEN
    RAISE EXCEPTION 'sale not found' USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*) INTO v_payments_count
  FROM public.sale_payments WHERE sale_id = p_sale_id;

  WITH all_blockers AS (
    -- Signed contract
    SELECT
      'contract'::text AS entity_type,
      ct.id::text AS id,
      'Contract semnat ' || COALESCE(ct.contract_number, ct.id::text) AS label,
      '/documente/' || ct.id::text AS route,
      NULL::text AS hint,
      1 AS sort_group
    FROM public.contracts ct
    WHERE ct.id = v_contract_id
      AND ct.status = 'signed'
      AND ct.deleted_at IS NULL

    UNION ALL

    -- Invoices (skip soft-deleted)
    SELECT
      'invoice'::text,
      i.id::text,
      'Factură ' || COALESCE(i.invoice_number, i.id::text) ||
        CASE
          WHEN i.anaf_status IN ('sent', 'accepted') THEN ' · trimisă ANAF'
          ELSE ''
        END AS label,
      '/facturi/' || i.id::text,
      NULL::text,
      2
    FROM public.invoices i
    WHERE i.sale_id = p_sale_id
      AND i.deleted_at IS NULL

    UNION ALL

    -- Payments aggregate
    SELECT
      'payments'::text,
      p_sale_id::text,
      v_payments_count || CASE WHEN v_payments_count = 1 THEN ' plată înregistrată'
                                ELSE ' plăți înregistrate' END AS label,
      '/vanzari/' || p_sale_id::text || '#plati',
      NULL::text,
      3
    WHERE v_payments_count > 0

    UNION ALL

    -- 🟥 Sarcini — TOATE stările, inclusiv închise.
    -- Ownerul: „Nimic nu dispare, chiar dacă e finalizată sau anulată."
    -- Fără filtru pe `status`: o sarcină închisă e tot o urmă a muncii cuiva,
    -- iar dacă vânzarea pleacă de sub ea, rămâne arătând spre nimic.
    SELECT
      'task'::text,
      t.id::text,
      'Sarcină' || COALESCE(' · ' || NULLIF(t.title, ''), '') ||
        CASE WHEN t.status IN ('completed', 'cancelled') THEN ' · închisă' ELSE '' END AS label,
      '/sarcini/' || t.id::text,
      'șterge sarcina întâi — altfel rămâne arătând spre o vânzare care nu mai există',
      4
    FROM public.tasks t
    WHERE t.related_sale_id = p_sale_id
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'entity_type', entity_type,
        'id', id,
        'label', label,
        'route', route,
        'hint', hint
      )
      ORDER BY sort_group, label
    ),
    '[]'::jsonb
  )
  INTO v_blockers
  FROM all_blockers;

  RETURN v_blockers;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_sale_delete_impact(p_sale_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_dealership_id UUID;
  v_sale_dealership_id UUID;
  v_result JSONB;
BEGIN
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_sale_dealership_id
  FROM public.sales WHERE id = p_sale_id;

  IF v_sale_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Sale not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_sale_dealership_id <> v_dealership_id THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  -- 🟥 `tasks` a plecat de aici: din migrarea asta sarcinile OPRESC ştergerea,
  -- deci n-au ce căuta în fereastra „ce se pierde". Altfel acelaşi rând ar
  -- spune şi „se şterge", şi „nu te las" — cele două se contrazic pe ecran.
  SELECT jsonb_build_object(
    'payments',            (SELECT COUNT(*) FROM public.sale_payments WHERE sale_id = p_sale_id),
    'notes',               (SELECT COUNT(*) FROM public.sale_notes WHERE sale_id = p_sale_id),
    'documents',           (SELECT COUNT(*) FROM public.sale_documents WHERE sale_id = p_sale_id),
    'communication_logs',  (SELECT COUNT(*) FROM public.communication_logs WHERE sale_id = p_sale_id),
    'status_transitions',  (SELECT COUNT(*) FROM public.sale_status_transitions WHERE sale_id = p_sale_id),
    'contracts_unlinked',          (SELECT COUNT(*) FROM public.contracts WHERE sale_id = p_sale_id AND deleted_at IS NULL),
    'customer_documents_unlinked', (SELECT COUNT(*) FROM public.customer_documents WHERE deal_id = p_sale_id),
    'activity_unlinked',           (SELECT COUNT(*) FROM public.activity_log WHERE sale_id = p_sale_id)
  ) INTO v_result;

  RETURN v_result;
END;
$function$;
