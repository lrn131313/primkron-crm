-- Fereastra de ştergere a lead-ului spune ce se pierde, nu o propoziţie scrisă
-- de mână.
--
-- ## Ce se vedea
--
-- Apeşi „Şterge" pe un lead. Fereastra scrie: „Lead-ul dispare din pipeline şi
-- nu poate fi adus înapoi." Atât. Nicio cifră.
--
-- Măsurat pe baza reală, 22 aug 2026: `deal_notes.deal_id` e pe CASCADE, iar
-- 7 lead-uri din 21 au notiţe — 9 notiţe cu totul. Ele pleacă odată cu lead-ul
-- şi omul nu află niciodată câte.
--
-- Comparaţie: pe uşa dubei scrie „duba pleacă". Adevărat, dar nu ăsta era
-- lucrul pe care voiai să-l ştii înainte să dai drumul la şofer.
--
-- ## De ce s-a întâmplat
--
-- Lead-ul era singura fereastră de ştergere fără funcţie de impact în bază.
-- Celelalte cinci întreabă baza; asta citea o propoziţie din `ceSeIntampla.ts`.
-- Iar fişierul acela îşi bate joc, în propriul comentariu, exact de clasa asta:
-- „Lead-ul va fi mutat în arhivă" pentru o arhivă care nu există. O propoziţie
-- scrisă de mână rămâne în urmă; o numărătoare din bază, nu.
--
-- ## De ce NU apare vânzarea aici
--
-- `sales.pipeline_deal_id` e pe SET NULL, deci ar fi al doilea copil. Dar din
-- 22 aug lead-ul din care a ieşit o vânzare NU se mai şterge deloc — îl opreşte
-- `get_lead_delete_blockers` şi paznicul de pe masă. Blocajele au ecranul lor.
-- Acelaşi rând n-are voie să spună şi „se pierde", şi „nu te las": pe ecran s-ar
-- contrazice. E regula deja aplicată când sarcinile au ieşit din
-- `get_sale_delete_impact`.
--
-- ## Securitate
--
-- Funcţia porneşte ÎNCHISĂ pentru `anon` — o ia declanşatorul
-- `trg_functiile_noi_pornesc_inchise`. Migrarea NU adaugă niciun GRANT.
-- Mesajele sunt cele deja traduse în `ERROR_MAP`.

create or replace function public.get_lead_delete_impact(p_deal_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_dealership_id   UUID;
  v_deal_dealership UUID;
  v_result          JSONB;
BEGIN
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();

  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_deal_dealership
  FROM public.sales_pipeline WHERE id = p_deal_id;

  IF v_deal_dealership IS NULL OR v_deal_dealership <> v_dealership_id THEN
    RAISE EXCEPTION 'lead not found' USING ERRCODE = '42501';
  END IF;

  -- Singurul copil care chiar pleacă odată cu lead-ul. Vânzarea (SET NULL) e
  -- BLOCAJ, nu pierdere — vezi antetul.
  SELECT jsonb_build_object(
    'notes', (SELECT COUNT(*) FROM public.deal_notes WHERE deal_id = p_deal_id)
  ) INTO v_result;

  RETURN v_result;
END;
$function$;

comment on function public.get_lead_delete_impact(uuid) is
  'Ce pleacă odată cu lead-ul. Numărat din bază, nu scris de mână în ecran. '
  'Vânzarea NU apare aici: ea OPREŞTE ştergerea, şi are ecranul ei de blocaje.';
