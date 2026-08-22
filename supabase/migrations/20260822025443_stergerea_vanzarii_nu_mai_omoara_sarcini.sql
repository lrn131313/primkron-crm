-- 🟥 Un `DELETE` scris de mână care ocolea lacătul pus cu o migrare înainte.
--
-- ## Ce se vedea
--
-- `20260822025242` a pus `tasks.related_sale_id` pe `on delete restrict`, deci
-- baza nu mai lasă vânzarea să plece de sub sarcinile ei. Dar drumul pe care îl
-- foloseşte APLICAŢIA nu e ştergerea directă — e `delete_sale_cascade`, iar
-- acolo stătea, scris de mână:
--
--     DELETE FROM public.tasks WHERE related_sale_id = p_sale_id;
--
-- Un `DELETE` scris în cod e invizibil pentru catalog: `pg_constraint` arată
-- cheia ca `RESTRICT` şi sarcinile ca supravieţuitoare, iar linia de mai sus le
-- omoară oricum. Clasa e măsurată de mai multe ori în proiectul ăsta.
--
-- Comparaţie: ai pus lacăt pe uşa din faţă, dar uşa din spate n-are nici clanţă
-- — se deschide din interior.
--
-- ## De ce nu se vede acum
--
-- Funcţia cheamă `get_sale_delete_blockers` ÎNAINTE şi se opreşte dacă e vreun
-- blocaj; din `20260822025242` sarcinile SUNT blocaj, deci linia a devenit
-- moartă. Dar codul mort care ştie să omoare nu e nevinovat: e destul ca cineva
-- să slăbească blocajele mâine, şi sarcinile pleacă iar în tăcere.
--
-- ## Ce se schimbă
--
--   1. Pleacă `DELETE FROM public.tasks` din `delete_sale_cascade`
--   2. Pleacă numărătoarea `'tasks'` din raportul funcţiei (nu se mai şterg,
--      deci n-au ce raporta)
--   3. Pleacă strângerea căilor din `task_attachments` — fişierele alea nu mai
--      pleacă pe drumul ăsta, fiindcă nici sarcinile lor nu pleacă
--
-- ⚠️ NU se atinge nimic altceva din funcţie. Ştergerea întregii firme
-- (`sterge_datele_firmei`) nu foloseşte drumul ăsta: ea trece prin toate mesele
-- în bucle, deci sarcinile pleacă acolo înaintea vânzărilor.

CREATE OR REPLACE FUNCTION public.delete_sale_cascade(p_sale_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_user_id UUID := auth.uid();
  v_dealership_id UUID;
  v_sale RECORD;
  v_counts JSONB;
  v_blockers JSONB;
  v_cai TEXT[];
  v_fisiere JSONB;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no auth.uid()' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_dealership_id FROM public.profiles WHERE id = v_user_id;
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;
  IF NOT (SELECT public.dealership_has_feature(v_dealership_id, 'module.sales')) THEN
    RAISE EXCEPTION 'feature_not_in_plan'
      USING ERRCODE = '42501', HINT = 'module.sales';
  END IF;

  SELECT id, dealership_id, customer_id, car_id, status
  INTO v_sale
  FROM public.sales
  WHERE id = p_sale_id;

  IF v_sale.id IS NULL THEN
    RAISE EXCEPTION 'Sale not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_sale.dealership_id <> v_dealership_id THEN
    RAISE EXCEPTION 'Cross-tenant access denied' USING ERRCODE = '42501';
  END IF;

  v_blockers := public.get_sale_delete_blockers(p_sale_id);
  IF jsonb_array_length(v_blockers) > 0 THEN
    RAISE EXCEPTION 'Vânzarea are % înregistrări asociate care trebuie șterse întâi.',
      jsonb_array_length(v_blockers)
      USING ERRCODE = '23503', DETAIL = v_blockers::text;
  END IF;

  -- 🟥 `'tasks'` a plecat din raport: din 22 aug 2026 sarcinile OPRESC
  -- ştergerea (`tasks_related_sale_id_fkey` e RESTRICT + blocaj cu nume), deci
  -- când ajungem aici sunt zero. Un contor care e mereu 0 arată ca o măsurătoare
  -- şi nu e.
  SELECT jsonb_build_object(
    'payments', (SELECT COUNT(*) FROM public.sale_payments WHERE sale_id = p_sale_id),
    'notes', (SELECT COUNT(*) FROM public.sale_notes WHERE sale_id = p_sale_id),
    'documents', (SELECT COUNT(*) FROM public.sale_documents WHERE sale_id = p_sale_id),
    'communication_logs', (SELECT COUNT(*) FROM public.communication_logs WHERE sale_id = p_sale_id),
    'invoices_unlinked',
      (SELECT COUNT(*) FROM public.invoices
       WHERE sale_id = p_sale_id AND deleted_at IS NULL)
  ) INTO v_counts;

  -- Fişierele de scos din depozit. `task_attachments` a plecat de aici din
  -- acelaşi motiv: sarcinile nu mai pleacă pe drumul ăsta, deci nici ataşamentele
  -- lor. Rămâne ce chiar dispare: documentele vânzării.
  SELECT array_agg(cale) INTO v_cai FROM (
    SELECT d.storage_path AS cale FROM public.sale_documents d WHERE d.sale_id = p_sale_id
  ) t WHERE cale IS NOT NULL;

  v_fisiere := public.caile_de_scos(v_cai);

  INSERT INTO public.activity_log (
    dealership_id, user_id, action_type, entity_type, entity_id,
    customer_id, car_id, description, metadata
  ) VALUES (
    v_dealership_id, v_user_id, 'sale_deleted', 'sales', p_sale_id,
    v_sale.customer_id, v_sale.car_id,
    'Vânzare ștearsă (' || v_sale.status || ')',
    v_counts || jsonb_build_object('fisiere_de_scos', jsonb_array_length(v_fisiere))
  );

  -- 🟥 Aici stătea `DELETE FROM public.tasks WHERE related_sale_id = p_sale_id;`
  -- — uşa din spate care ocolea lacătul de pe cheie.
  DELETE FROM public.communication_logs WHERE sale_id = p_sale_id;
  DELETE FROM public.sales WHERE id = p_sale_id;

  RETURN v_counts || jsonb_build_object('fisiere', v_fisiere);
END;
$function$;
