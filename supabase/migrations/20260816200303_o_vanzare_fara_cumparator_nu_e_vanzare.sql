-- O vânzare fără cumpărător nu e o vânzare.
--
-- ## Ce se vedea
--
-- Puteai lua o maşină din listă, îi puneai „Vândut" din meniul de status, şi
-- gata: maşina era vândută nimănui. Fişa clientului nu ştia că a cumpărat-o,
-- raportul pe sursă de lead nu o vedea, iar dacă mâine cineva întreba „cui am
-- vândut Tucson-ul?", răspunsul nu exista nicăieri.
--
-- Măsurat azi, 16 aug 2026: 22 de maşini „Vândut" şi una „Vânzare în curs"
-- fără cumpărător. Toate 23 din seed/import, niciuna cu vânzare sau contract
-- semnat în spate.
--
-- ## Două găuri, nu una
--
-- **Prima** e în interfaţă: meniul de status trimitea chiar el `sold_to = null`
-- când alegeai orice altceva decât „Rezervat" — deci ştergea cumpărătorul
-- fix în clipa în care ar fi trebuit să-l ceară.
--
-- **A doua** e aici, în bază, şi e mai urâtă fiindcă n-o vezi: când o vânzare
-- ajunge la „contract semnat", declanşatorul încuie maşina pe „Vânzare în
-- curs" — dar nu-i scrie cumpărătorul, deşi rândul de vânzare îl are chiar
-- lângă. Ca un chelner care marchează masa ocupată şi uită să scrie pentru
-- cine. Abia la livrare se completa.
--
-- ## Ce se face
--
-- 1. Cascada vânzărilor duce cumpărătorul cu ea peste tot unde încuie maşina
--    (`sold_pending`), nu doar la livrare.
-- 2. Paznicul de lângă coloană refuză o maşină care INTRĂ în „Vândut" fără
--    cumpărător — şi refuză şi ştergerea cumpărătorului de pe una vândută.
--
-- ## Ce NU face
--
-- Rândurile vechi rămân editabile. Cele 23 de maşini fără cumpărător nu se
-- blochează: le poţi schimba preţul, poza, orice — doar că nu poţi INTRA din
-- nou în „Vândut" fără să spui cui. Nu ghicim cumpărători pentru ele.
--
-- Nu se atinge de „Rezervat" (regula ownerului, 16 aug 2026: „poţi rezerva
-- maşina general sau poţi rezerva per client, este ok") şi nici de „Vânzare
-- în curs", care e o încuietoare, nu o vânzare.
--
-- Probă: `scripts/proba-vanzarea-sta-lipita-de-status.sql`, probele 6–10.
-- Înainte de migrarea asta pică 6 şi 9.

-- ── 1. Cascada vânzărilor duce cumpărătorul cu ea ─────────────────────────
create or replace function public.fn_sync_car_status_on_sale()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
DECLARE
  v_other_active_sale BOOLEAN;
BEGIN
  -- ============================================================
  -- INSERT path
  -- ============================================================
  IF TG_OP = 'INSERT' AND NEW.car_id IS NOT NULL THEN
    IF NEW.status = 'castigat' THEN
      UPDATE public.cars SET status = 'reserved'
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
        AND status = 'available';
    ELSIF NEW.status IN ('contract_semnat', 'pregatire_livrare') THEN
      -- sold_to: maşina încuiată ştie de-acum PENTRU CINE e încuiată.
      UPDATE public.cars SET status = 'sold_pending', sold_to = NEW.customer_id
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
        AND status IN ('available', 'reserved');
    ELSIF NEW.status = 'livrat' THEN
      UPDATE public.cars
      SET status = 'sold', sold_to = NEW.customer_id, sold_at = now()
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id;
    END IF;
    RETURN NEW;
  END IF;

  -- ============================================================
  -- UPDATE path
  -- ============================================================
  IF TG_OP = 'UPDATE' THEN
    -- Car swap: release old, lock new according to current sale status
    IF NEW.car_id IS DISTINCT FROM OLD.car_id THEN
      IF OLD.car_id IS NOT NULL THEN
        UPDATE public.cars
        SET status = 'available', sold_at = NULL, sold_to = NULL
        WHERE id = OLD.car_id AND dealership_id = NEW.dealership_id
          AND status IN ('reserved', 'sold_pending')
          AND (sold_to = OLD.customer_id OR sold_to IS NULL);
      END IF;
      IF NEW.car_id IS NOT NULL THEN
        IF NEW.status = 'castigat' THEN
          UPDATE public.cars SET status = 'reserved'
          WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
            AND status = 'available';
        ELSIF NEW.status IN ('contract_semnat', 'pregatire_livrare') THEN
          UPDATE public.cars SET status = 'sold_pending', sold_to = NEW.customer_id
          WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
            AND status IN ('available', 'reserved');
        END IF;
      END IF;
    END IF;

    -- Entering castigat from any non-won-group status (including pierdut)
    IF NEW.status = 'castigat'
       AND (OLD.status IS NULL OR OLD.status IN ('prospect','calificat','oferta','negociere','pierdut'))
       AND NEW.car_id IS NOT NULL THEN
      UPDATE public.cars SET status = 'reserved'
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
        AND status = 'available';
    END IF;

    -- Entering firm-lock group (contract_semnat / pregatire_livrare) from
    -- non-firm-lock — includes pierdut so revival re-locks the car.
    IF NEW.status IN ('contract_semnat', 'pregatire_livrare')
       AND (OLD.status IS NULL OR OLD.status NOT IN ('contract_semnat','pregatire_livrare','livrat'))
       AND NEW.car_id IS NOT NULL THEN
      UPDATE public.cars SET status = 'sold_pending', sold_to = NEW.customer_id
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
        AND status IN ('available', 'reserved');
    END IF;

    -- Regression from firm-lock back to castigat: car back to reserved
    IF NEW.status = 'castigat'
       AND OLD.status IN ('contract_semnat', 'pregatire_livrare')
       AND NEW.car_id IS NOT NULL THEN
      UPDATE public.cars SET status = 'reserved'
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
        AND status = 'sold_pending';
    END IF;

    -- Entering livrat: flip car to sold + sold_to/sold_at
    IF NEW.status = 'livrat'
       AND OLD.status IS DISTINCT FROM 'livrat'
       AND NEW.car_id IS NOT NULL THEN
      UPDATE public.cars
      SET status = 'sold', sold_at = now(), sold_to = NEW.customer_id
      WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id;
    END IF;

    -- Leaving livrat: car back to sold_pending (firm) or reserved (soft)
    IF OLD.status = 'livrat'
       AND NEW.status IS DISTINCT FROM 'livrat'
       AND NEW.car_id IS NOT NULL THEN
      IF NEW.status IN ('contract_semnat', 'pregatire_livrare') THEN
        -- Rămâne încuiată pentru acelaşi om; se pierde doar data vânzării.
        UPDATE public.cars
        SET status = 'sold_pending', sold_at = NULL, sold_to = NEW.customer_id
        WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
          AND status = 'sold'
          AND (sold_to = OLD.customer_id OR sold_to IS NULL);
      ELSIF NEW.status = 'castigat' THEN
        UPDATE public.cars
        SET status = 'reserved', sold_at = NULL, sold_to = NULL
        WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
          AND status = 'sold'
          AND (sold_to = OLD.customer_id OR sold_to IS NULL);
      ELSE
        UPDATE public.cars
        SET status = 'available', sold_at = NULL, sold_to = NULL
        WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
          AND status = 'sold'
          AND (sold_to = OLD.customer_id OR sold_to IS NULL);
      END IF;
    END IF;

    -- Entering pierdut: release car if no other active sale holds it
    IF NEW.status = 'pierdut'
       AND OLD.status IS DISTINCT FROM 'pierdut'
       AND NEW.car_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.sales
        WHERE car_id = NEW.car_id AND id != NEW.id
          AND status IN ('castigat','contract_semnat','pregatire_livrare','livrat')
      ) INTO v_other_active_sale;

      IF NOT v_other_active_sale THEN
        UPDATE public.cars
        SET status = 'available', sold_at = NULL, sold_to = NULL
        WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
          AND status IN ('reserved', 'sold_pending');
      END IF;
    END IF;

    -- Regression from won-group to pre-decision: release car if free
    IF NEW.status IN ('prospect', 'calificat', 'oferta', 'negociere')
       AND OLD.status IN ('castigat', 'contract_semnat', 'pregatire_livrare')
       AND NEW.car_id IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.sales
        WHERE car_id = NEW.car_id AND id != NEW.id
          AND status IN ('castigat','contract_semnat','pregatire_livrare','livrat')
      ) INTO v_other_active_sale;

      IF NOT v_other_active_sale THEN
        UPDATE public.cars
        SET status = 'available', sold_at = NULL, sold_to = NULL
        WHERE id = NEW.car_id AND dealership_id = NEW.dealership_id
          AND status IN ('reserved', 'sold_pending');
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- ── 2. Paznicul cere cumpărătorul ─────────────────────────────────────────
create or replace function public.vanzarea_sta_lipita_de_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- 1. Data vânzării trăieşte doar cât ţine „Vândut".
  if new.status is distinct from 'sold' then
    new.sold_at := null;
  elsif tg_op = 'UPDATE' and old.status is distinct from 'sold' then
    new.sold_at := now();
  end if;

  -- 2. Un om stă lipit de maşină doar unde are ce căuta.
  if coalesce(new.status, '') not in ('sold', 'sold_pending', 'reserved') then
    new.sold_to := null;
  end if;

  -- 3. O vânzare fără cumpărător nu e o vânzare.
  --
  -- Se aprinde în trei situaţii, toate NOI: rând nou născut vândut, maşină
  -- care INTRĂ acum în „Vândut", sau maşină vândută căreia i se şterge
  -- cumpărătorul de pe ea. Un rând vechi, care n-a avut niciodată cumpărător
  -- şi nu-şi schimbă statusul, rămâne editabil.
  --
  -- ⚠️ Doar „Vândut", nu şi „Vânzare în curs". „Vânzare în curs" e o
  -- ÎNCUIETOARE, nu o vânzare: pui maşina deoparte cât se face hârtia, iar
  -- omul poate să nu fie încă în CRM. „Vândut" e altceva — de acolo ies
  -- factură, contract şi garanţie, şi toate trei au nevoie de un nume.
  if coalesce(new.status, '') = 'sold'
     and new.sold_to is null
     and (tg_op = 'INSERT'
          or old.status is distinct from new.status
          or old.sold_to is not null) then
    raise exception 'Nu poți marca mașina „Vândut” fără să spui cine o cumpără.'
      using errcode = '23514',
            hint = 'Alege clientul cumpărător. Dacă vânzarea e în lucru, treci prin fluxul de Vânzări.';
  end if;

  return new;
end;
$$;

comment on function public.vanzarea_sta_lipita_de_status() is
  'Ţine cars.sold_at şi cars.sold_to în acord cu cars.status, la FIECARE scriere. Data vânzării doar pe „sold"; cumpărătorul/cine a rezervat doar pe „sold", „sold_pending", „reserved"; iar în „sold" nu se INTRĂ fără cumpărător (doar pentru intrări noi — rândurile vechi fără cumpărător rămân editabile).';
