-- 💰🗑️ Vânzarea nu mai minte că a șters fișierele.
--
-- ## Ce se vedea
--
-- Ștergi o vânzare. Actele ei — contracte scanate, dovezi de plată — rămân în
-- depozit. Pe veci.
--
-- ## Dovada, scrisă chiar de aplicație, din 13 mai 2026
--
-- Funcția încerca să șteargă fișierele **direct din SQL**:
--
--     DELETE FROM storage.objects WHERE bucket_id = 'sale-files' AND name LIKE …
--
-- Supabase are un paznic pe masa aia (`protect_objects_delete`) care refuză
-- ORICE ștergere pornită din SQL, cu eroarea „drepturi insuficiente". Iar
-- funcția prindea refuzul și îl transforma într-un număr:
--
--     EXCEPTION WHEN insufficient_privilege THEN v_deleted_storage := -1;
--
-- `-1` însemna „n-am putut". Se scria în jurnal și se întorcea ecranului, care
-- îl sărea din numărătoare. Nimeni nu-l vedea vreodată. E ca un aparat de tuns
-- iarba care se aprinde, huruie și nu taie nimic — dar are un beculeț roșu în
-- spate, pe care nu se uită nimeni.
--
-- Măsurat azi în `activity_log`: singura vânzare ștearsă vreodată cu codul ăsta,
-- pe **13 mai 2026**, a înregistrat `"storage_objects": -1`. Mărturisirea stă
-- acolo de trei luni.
--
-- ## A doua ușă, la al doilea nivel
--
-- Funcția șterge explicit și **sarcinile** legate de vânzare. De o sarcină
-- atârnă anexe (`task_attachments`), care cad în cascadă — și își lasă fișierele
-- în depozit.
--
-- 🟥 Ușa asta NU se vede în harta cheilor străine: `tasks.related_sale_id` e
-- `SET NULL`, deci pe hârtie sarcinile ar supraviețui vânzării. Le omoară o
-- linie de `DELETE` scrisă în funcție. **Orice `DELETE` scris de mână într-o
-- funcție e invizibil pentru catalog** — se găsește doar citind funcția.
--
-- ## Ce s-a schimbat
--
-- Baza nu mai încearcă ce nu poate. Adună căile REALE înainte de ștergere —
-- ale actelor vânzării ȘI ale anexelor sarcinilor — și le întoarce ecranului ca
-- perechi `{galeata, cale}` (`caile_de_scos`). Ecranul le scoate prin API-ul de
-- depozit, singurul drum care merge.
--
-- Nici prefixul nu se mai scrie de mână (`<firma>/sales/<vânzare>/`): se citesc
-- căile scrise în bază, iar găleata se ia din catalogul depozitului.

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
  -- Plan tier gate (Slice 6 defense-in-depth — RLS Layer 1 is in 20260519130000)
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

  SELECT jsonb_build_object(
    'payments', (SELECT COUNT(*) FROM public.sale_payments WHERE sale_id = p_sale_id),
    'notes', (SELECT COUNT(*) FROM public.sale_notes WHERE sale_id = p_sale_id),
    'documents', (SELECT COUNT(*) FROM public.sale_documents WHERE sale_id = p_sale_id),
    'tasks', (SELECT COUNT(*) FROM public.tasks WHERE related_sale_id = p_sale_id),
    'communication_logs', (SELECT COUNT(*) FROM public.communication_logs WHERE sale_id = p_sale_id),
    'invoices_unlinked',
      (SELECT COUNT(*) FROM public.invoices
       WHERE sale_id = p_sale_id AND deleted_at IS NULL)
  ) INTO v_counts;

  -- 🟥 Căile se adună ACUM, cât rândurile mai există. Baza NU poate șterge din
  -- depozit — le dă ecranului, care are voie.
  SELECT array_agg(cale) INTO v_cai FROM (
    SELECT d.storage_path AS cale FROM public.sale_documents d WHERE d.sale_id = p_sale_id
    -- Sarcinile vânzării se șterg mai jos printr-un DELETE scris de mână, deci
    -- anexele lor cad în cascadă. Harta cheilor străine nu arată drumul ăsta.
    UNION ALL
    SELECT a.storage_path FROM public.task_attachments a
      JOIN public.tasks t ON t.id = a.task_id
     WHERE t.related_sale_id = p_sale_id
  ) t WHERE cale IS NOT NULL;

  v_fisiere := public.caile_de_scos(v_cai);

  INSERT INTO public.activity_log (
    dealership_id, user_id, action_type, entity_type, entity_id,
    customer_id, car_id, description, metadata
  ) VALUES (
    v_dealership_id, v_user_id, 'sale_deleted', 'sales', p_sale_id,
    v_sale.customer_id, v_sale.car_id,
    'Vânzare ștearsă (' || v_sale.status || ')',
    -- Se notează câte fișiere au fost DATE ecranului, nu câte a șters baza:
    -- baza n-a șters niciodată niciunul, iar vechiul „-1" ascundea exact asta.
    v_counts || jsonb_build_object('fisiere_de_scos', jsonb_array_length(v_fisiere))
  );

  DELETE FROM public.tasks WHERE related_sale_id = p_sale_id;
  DELETE FROM public.communication_logs WHERE sale_id = p_sale_id;
  DELETE FROM public.sales WHERE id = p_sale_id;

  RETURN v_counts || jsonb_build_object('fisiere', v_fisiere);
END;
$function$;
