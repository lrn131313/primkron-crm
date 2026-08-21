-- Îndreptare imediată: `customers` n-are coloana `name`.
--
-- Migrarea de dinainte (`20260821233716`) scria `cu.name`. Funcţia s-a creat
-- fără să crâcnească — Postgres nu verifică numele coloanelor dintr-o funcţie
-- PL/pgSQL decât când o CHEMI. Prima chemare a dat `42703: column cu.name
-- does not exist`, adică ştergerea unui lead pica cu o eroare de bază de date
-- în loc să spună ce o blochează.
--
-- Comparaţie: ai pus lacătul pe uşă, dar cheia nu intră în broască. Uşa pare
-- încuiată — de fapt nu poate fi nici deschisă, nici încuiată.
--
-- Numele se compune ca peste tot altundeva: firma dacă există, altfel
-- prenume + nume. Vezi `20260727064006` şi `20260818183007`.
--
-- (Clientul nu poate lipsi: `sales_customer_id_fkey` e `ON DELETE RESTRICT`.
--  Rezerva e pentru rândul fără niciun nume scris, nu pentru client şters.)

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
        COALESCE(
          NULLIF(TRIM(cu.company_name), ''),
          NULLIF(TRIM(CONCAT_WS(' ', cu.first_name, cu.last_name)), ''),
          'client fără nume'
        ) ||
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
