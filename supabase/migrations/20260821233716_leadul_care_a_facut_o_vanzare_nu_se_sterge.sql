-- Lead-ul care a scos o vânzare nu se mai şterge.
--
-- # Ce se vedea
--
-- Deschizi un lead câştigat, apeşi „Şterge", primeşti „Lead șters". Vânzarea
-- născută din el rămâne — dar fără origine: `sales.pipeline_deal_id` devine
-- NULL, tăcut, fiindcă cheia era `ON DELETE SET NULL`.
--
-- Măsurat 22 aug 2026, în tranzacţie anulată: lead „Deal Elena - Audi"
-- (20bc299b) → şters 1 rând → vânzarea 53048501 rămasă cu
-- `pipeline_deal_id = NULL`. Şase din cele 21 de lead-uri au vânzare.
--
-- Comparaţie: rupi din dosar pagina pe care scrie de unde a venit clientul.
-- Vânzarea rămâne, dar nu mai ştie nimeni din ce a ieşit.
--
-- # Criteriul: „are vânzare", NU „scrie castigat"
--
-- Cele două nu coincid. Măsurat: 7 lead-uri pe `castigat`, 6 cu vânzare. Al
-- şaptelea a intrat direct prin `INSERT`, iar `trg_pipeline_won_to_sale` e
-- AFTER UPDATE — n-a fabricat nicio vânzare. Un lead fără vânzare n-are ce
-- ţine: nu-l blocăm.
--
-- # Unde stă paza
--
-- Acelaşi tipar ca la maşină, client, vânzare, factură şi comandă de service:
-- funcţia de piedici e chemată ŞI de ecran (ca să arate lista cu link), ŞI de
-- `_paznicul_stergerii` din bază (ca să oprească orice alt drum). Aceeaşi
-- funcţie în amândouă locurile — nu pot spune lucruri diferite.
--
-- ⚠️ Portiţa `pleaca_toata_firma()` din paznic e OBLIGATORIE. Fără ea,
-- `sterge_datele_firmei` (ştergerea la 90 de zile) înghite `23503`, bucla nu
-- mai face progres, se dă totul înapoi şi firma devine imposibil de şters —
-- fără nicio alarmă afară.

create or replace function public.get_lead_delete_blockers(p_deal_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_dealership_id UUID;
  v_deal_dealership UUID;
  v_blockers JSONB;
BEGIN
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_deal_dealership
  FROM public.sales_pipeline WHERE id = p_deal_id;
  IF v_deal_dealership IS NULL OR v_deal_dealership <> v_dealership_id THEN
    RAISE EXCEPTION 'lead not found' USING ERRCODE = '42501';
  END IF;

  WITH all_blockers AS (
    -- Vânzarea ieşită din lead. Fără filtru pe `deleted_at`: coşul e încuiat,
    -- dar dacă un rând tot ajunge acolo, cheia străină îl ţine la fel de tare.
    SELECT
      'sale'::text AS entity_type,
      s.id::text AS id,
      'Vânzare ieșită din acest lead · ' ||
        COALESCE(NULLIF(TRIM(cu.name), ''), 'client șters') ||
        COALESCE(' · ' || NULLIF(TRIM(ca.make || ' ' || ca.model), ''), '') ||
        CASE WHEN s.deleted_at IS NOT NULL THEN ' · (în coș)' ELSE '' END AS label,
      '/vanzari/' || s.id::text AS route,
      'șterge întâi vânzarea, din modulul Vânzări'::text AS hint,
      1 AS sort_group
    FROM public.sales s
    LEFT JOIN public.customers cu ON cu.id = s.customer_id
    LEFT JOIN public.cars ca ON ca.id = s.car_id
    WHERE s.pipeline_deal_id = p_deal_id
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

comment on function public.get_lead_delete_blockers(uuid) is
  'Ce ţine un lead pe loc: vânzarea ieşită din el. Chemată şi de ecran, şi de trg_paznicul_stergerii de pe sales_pipeline.';

drop trigger if exists trg_paznicul_stergerii on public.sales_pipeline;
create trigger trg_paznicul_stergerii
  before delete on public.sales_pipeline
  for each row execute function public._paznicul_stergerii('get_lead_delete_blockers');
