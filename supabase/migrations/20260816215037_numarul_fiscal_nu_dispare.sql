-- 🟥 Un număr luat din seria fiscală nu mai poate dispărea.
--
-- ## Ce se vedea
--
-- Factura `PKR-2026-0002` — număr fiscal adevărat, luat din seria PKR — se ștergea
-- curat, prin butonul din aplicație. Fereastra de confirmare arăta lista de blocaje
-- GOALĂ. Iar contorul seriei rămânea la 2, pentru că nu se dă niciodată înapoi.
--
-- Rezultatul, măsurat pe baza reală (probă dată înapoi, 17 aug 2026):
--   jurnalul de vânzări arată PKR-2026-0001, contorul spune 2,
--   iar 0002 e un gol pe care nu-l mai poate explica nimeni.
--
-- Comparație: e carnetul de chitanțe cu foi numerate. Dacă rupi foaia 47, rămâne o
-- gaură între 46 și 48, și primul inspector care se uită întreabă „unde e 47?".
--
-- ## De ce e grav
--
-- OMFP 2634/2015, Anexa 1 pct. 24 cere numerotare **secvențială**; pct. 14 și 15 spun
-- că documentul întocmit greșit **se anulează și se păstrează** — nu dispare.
-- Legea 82/1991 art. 41 pct. 2 lit. b) + art. 42: amendă 300–4.000 lei. Art. 26:
-- obligație de reconstituire în 30 de zile — și aici e capcana, pentru că baza e pe
-- Supabase Free, adică ZERO copii de siguranță. Contravenția nu s-ar putea închide.
--
-- ## Regula pusă aici
--
-- Criteriul NU e „e factură". E: **a consumat un număr dintr-un registru** (`series_id`
-- nu e gol) sau **a plecat la ANAF**. Proformele și ciornele — care n-au luat niciun
-- număr — rămân ștergibile, pentru că dispariția lor nu lasă nicio gaură.
--
-- Paza stă în BAZĂ, nu în RPC. Măsurat: sunt 53 de politici RLS de DELETE în `public`,
-- iar toate regulile de blocaj de până acum trăiau doar în funcții RPC — un
-- `.from('invoices').delete()` din client le ocolea pe toate.
--
-- Singura poartă: ștergerea întregii firme la ziua 90 (registrul de păstrare). Acolo
-- pleacă tot, la instrucțiunea scrisă a dealerului, iar `sterge_datele_firmei` aprinde
-- singură semnalul de sesiune care dă declanșatorul la o parte.

create or replace function public.numarul_fiscal_nu_dispare()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Poarta de la ziua 90: pleacă toată firma, cu tot cu evidența ei.
  if coalesce(current_setting('primkron.pleaca_toata_firma', true), '') = 'da' then
    return old;
  end if;

  if old.series_id is not null then
    raise exception
      'Factura % a luat numărul din seria fiscală. Un număr consumat nu se mai poate șterge — ar rămâne un gol în numerotare.',
      coalesce(nullif(old.invoice_number, ''), old.id::text)
      using errcode = '23514',
            hint = 'Dacă factura e greșită: anuleaz-o (rămâne în evidență, cu numărul ei) sau emite un storno.';
  end if;

  if coalesce(old.anaf_status, '') in ('sent', 'accepted') then
    raise exception
      'Factura % a plecat deja la ANAF (%). Nu se mai poate șterge.',
      coalesce(nullif(old.invoice_number, ''), old.id::text), old.anaf_status
      using errcode = '23514',
            hint = 'Corecția se face doar prin storno, cu serie și număr noi.';
  end if;

  return old;
end;
$$;

drop trigger if exists trg_numarul_fiscal_nu_dispare on public.invoices;
create trigger trg_numarul_fiscal_nu_dispare
  before delete on public.invoices
  for each row execute function public.numarul_fiscal_nu_dispare();


-- Fereastra de confirmare trebuie să spună acelaşi lucru ca baza, ALTFEL omul
-- apasă butonul roşu şi primeşte o eroare brută de Postgres. Blocajul se arată
-- cu motivul scris pe înţelesul lui.
create or replace function public.get_invoice_delete_blockers(p_invoice_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_dealership_id UUID;
  v_invoice_dealership UUID;
  v_blockers JSONB;
BEGIN
  -- Tenant gate
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_invoice_dealership
  FROM public.invoices WHERE id = p_invoice_id;
  IF v_invoice_dealership IS NULL OR v_invoice_dealership <> v_dealership_id THEN
    RAISE EXCEPTION 'invoice not found' USING ERRCODE = '42501';
  END IF;

  WITH all_blockers AS (
    -- Act fiscal: a consumat un număr din serie SAU a plecat la ANAF.
    -- Un singur rând, cu motivul potrivit — două rânduri pentru aceeaşi factură
    -- s-ar aduna în listă ca „2 facturi", ceea ce ar fi minciună.
    SELECT
      'invoice'::text AS entity_type,
      i.id::text AS id,
      'Factură ' || COALESCE(NULLIF(i.invoice_number, ''), i.id::text) ||
        CASE WHEN i.series_id IS NOT NULL
             THEN ' · număr luat din seria fiscală'
             ELSE ' · trimisă la ANAF' END AS label,
      '/facturi/' || i.id::text AS route,
      CASE WHEN i.series_id IS NOT NULL
        THEN 'Numărul a fost luat din registrul de facturi și nu se dă înapoi. Dacă rândul dispare, rămâne un gol în numerotare pe care nu-l mai poate explica nimeni la control. Anulează factura — rămâne în evidență, cu numărul ei — sau emite un storno.'
        ELSE 'Factura a plecat deja la ANAF. Corecția se face doar prin storno, cu serie și număr noi.'
      END::text AS hint,
      1 AS sort_group
    FROM public.invoices i
    WHERE i.id = p_invoice_id
      AND (i.series_id IS NOT NULL OR i.anaf_status IN ('sent', 'accepted'))

    UNION ALL

    -- Storno child invoices (one per row)
    SELECT
      'invoice'::text,
      s.id::text,
      'Storno ' || COALESCE(NULLIF(s.invoice_number, ''), s.id::text),
      '/facturi/' || s.id::text,
      NULL::text,
      2
    FROM public.invoices s
    WHERE s.original_invoice_id = p_invoice_id
      AND s.deleted_at IS NULL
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


-- Ştergerea firmei la ziua 90 aprinde semnalul care dă declanşatorul la o parte.
-- Fără linia asta, mătura de la ziua 90 s-ar opri la prima factură numerotată —
-- iar excepţia (23514) nu e nici `foreign_key_violation`, nici `restrict_violation`,
-- deci n-ar fi prinsă de bucla de mai jos: ar cădea toată ştergerea.
create or replace function public.sterge_datele_firmei(p_dealership_id uuid, p_in_gol boolean DEFAULT true)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  r          record;
  v_unde     text;
  v_n        bigint;
  v_progres  boolean;
  v_pas      integer := 0;
  v_sters    jsonb := '{}'::jsonb;
  v_ramase   jsonb := '{}'::jsonb;
  v_total    bigint := 0;
  v_desprinsi integer := 0;
BEGIN
  IF coalesce(auth.role(), '') <> 'service_role' THEN
    RAISE EXCEPTION 'Stergerea datelor se cere doar de pe server (service_role).';
  END IF;

  IF p_in_gol THEN
    FOR r IN SELECT masa, randuri FROM public.ce_date_are_firma(p_dealership_id) LOOP
      CONTINUE WHEN r.masa = 'stergeri_firme';
      v_sters := v_sters || jsonb_build_object(r.masa, r.randuri);
      v_total := v_total + r.randuri;
    END LOOP;
    RETURN jsonb_build_object(
      'in_gol', true, 'izbutit', true, 'dat_inapoi', false, 'randuri', v_sters,
      'total', v_total, 'ramase', '{}'::jsonb, 'pasi', 0,
      'desprinsi', (select count(*) from public.profiles p
                     where p.dealership_id = p_dealership_id
                       and exists (select 1 from public.user_roles ur
                                    where ur.user_id = p.id
                                      and ur.role in ('owner', 'saas_admin'))));
  END IF;

  /* Punctul de salvare. Tot ce urmează ori se face de tot, ori se dă înapoi. */
  BEGIN
    /* Semnalul care spune paznicilor de acte fiscale „pleacă toată firma".
       `true` = ţine doar cât ţine tranzacţia asta; nu scapă în afara ei. */
    PERFORM set_config('primkron.pleaca_toata_firma', 'da', true);

    /* Cine RAMANE se desprinde, nu se sterge: pastreaza fisa, pierde firma si
       rolul de patron. Asta E un lead. */
    WITH raman AS (
      SELECT p.id
      FROM public.profiles p
      WHERE p.dealership_id = p_dealership_id
        AND EXISTS (SELECT 1 FROM public.user_roles ur
                     WHERE ur.user_id = p.id AND ur.role IN ('owner', 'saas_admin'))
    ),
    fara_rol AS (
      DELETE FROM public.user_roles ur
      USING raman WHERE ur.user_id = raman.id AND ur.role = 'owner'
      RETURNING 1
    ),
    fara_firma AS (
      UPDATE public.profiles p SET dealership_id = NULL
      FROM raman WHERE p.id = raman.id
      RETURNING 1
    )
    SELECT count(*) INTO v_desprinsi FROM fara_firma;

    LOOP
      v_pas := v_pas + 1;
      v_progres := false;

      FOR r IN
        SELECT masa, legatura FROM public.ce_date_are_firma(p_dealership_id)
        ORDER BY (legatura IS NULL), masa
      LOOP
        CONTINUE WHEN r.masa = 'stergeri_firme';
        v_unde := public._unde_e_firma(r.masa);
        CONTINUE WHEN v_unde IS NULL;

        BEGIN
          EXECUTE format('delete from public.%I t where %s', r.masa, v_unde)
            USING p_dealership_id;
          GET DIAGNOSTICS v_n = ROW_COUNT;
          IF v_n > 0 THEN
            v_progres := true;
            v_sters := v_sters || jsonb_build_object(
              r.masa, coalesce((v_sters ->> r.masa)::bigint, 0) + v_n);
            v_total := v_total + v_n;
          END IF;
        EXCEPTION WHEN foreign_key_violation OR restrict_violation THEN
          NULL;
        END;
      END LOOP;

      EXIT WHEN NOT v_progres;
      IF v_pas > 20 THEN
        RAISE EXCEPTION 'Stergerea nu se termina dupa 20 de treceri — ceva se tine de ceva.';
      END IF;
    END LOOP;

    FOR r IN SELECT masa, randuri FROM public.ce_date_are_firma(p_dealership_id) LOOP
      CONTINUE WHEN r.masa = 'stergeri_firme';
      v_ramase := v_ramase || jsonb_build_object(r.masa, r.randuri);
    END LOOP;

    /* Semnal INTERN, prins mai jos. Nu iese niciodată în afara funcţiei —
       rolul lui e doar să dea baza înapoi la punctul de salvare. */
    IF v_ramase <> '{}'::jsonb THEN
      RAISE EXCEPTION 'a ramas ceva' USING errcode = 'PK090';
    END IF;

    DELETE FROM public.dealerships WHERE id = p_dealership_id;

  EXCEPTION WHEN sqlstate 'PK090' THEN
    /* Baza a dat totul înapoi: firma e întreagă, dovezile sunt la locul lor,
       mâine se reîncearcă. */
    RETURN jsonb_build_object(
      'in_gol', false, 'izbutit', false, 'dat_inapoi', true, 'randuri', v_sters,
      'total', v_total, 'ramase', v_ramase, 'pasi', v_pas, 'desprinsi', 0);
  END;

  RETURN jsonb_build_object(
    'in_gol', false, 'izbutit', true, 'dat_inapoi', false, 'randuri', v_sters,
    'total', v_total, 'ramase', '{}'::jsonb, 'pasi', v_pas, 'desprinsi', v_desprinsi);
END;
$function$;

revoke all on function public.sterge_datele_firmei(uuid, boolean) from authenticated;
