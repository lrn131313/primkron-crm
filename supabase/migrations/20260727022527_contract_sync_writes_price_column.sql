-- Sincronizarea vânzare → contract scria DOAR textul înghețat al chip-urilor din
-- `body_json`. Coloana `contracts.sale_price` — pe care o citesc TOATE rapoartele
-- financiare — rămânea pe valoarea veche. Efectul, măsurat pe date reale
-- (2026-07-27): vânzarea 1b7f5808 are 18.500, iar contractul ei generat 16.900.
-- Tabul „Vânzări" raportează 18.500, tabul „Financiar" 16.900, pentru aceeași
-- tranzacție, la nesfârșit. PDF-ul arăta cifra nouă, raportul pe cea veche.
--
-- Două schimbări:
--
-- 1. `p_sale_price` (opțional): când e trimis, se scrie și coloana. Numărul vine
--    de la client, nu se parsează din textul formatat — „21.600 euro" are
--    separator de mii „.", spațiu insecabil și cuvânt de monedă; un parser SQL ar
--    fi un al doilea formatter care poate să difere de cel din TypeScript.
--    `discount` se recalculează ca listă − final, ca perechea din coloane să
--    rămână coerentă pentru rapoarte.
--
-- 2. Documentele care tipăresc TOATE TREI cifrele (ofertă, Anexa 1 —
--    „Preț Listă / Reducere comercială / VALOARE PLATĂ") sunt REFUZATE la
--    sincronizarea de preț, nu rescrise. Până acum li se rescria doar a treia
--    linie, deci pe hârtia primită de client rămânea 21.500 − 300 = 20.000.
--    Prețul de listă nu poate fi corectat pe un document generat (e înghețat,
--    migrarea 20260727015906), deci singura variantă onestă e să spunem că
--    documentul trebuie reemis. Contractul cadru și cel național tipăresc o
--    singură cifră, deci la ele rescrierea lasă hârtia coerentă.
drop function if exists public.apply_contract_sync(uuid, jsonb, uuid[]);

create or replace function public.apply_contract_sync(
  p_sale_id uuid,
  p_field_changes jsonb,
  p_contract_ids uuid[],
  p_sale_price numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_dealership_id UUID;
  v_sale RECORD;
  v_contract RECORD;
  v_new_body JSONB;
  v_updated UUID[] := ARRAY[]::UUID[];
  v_skipped UUID[] := ARRAY[]::UUID[];
  v_blocked JSONB := '[]'::jsonb;
  v_new_discount NUMERIC;
  -- Tipurile care tipăresc întreaga defalcare de preț. Oglindește
  -- `PRICE_BREAKDOWN_DOC_TYPES` din TypeScript, dispărut de acolo pe 27 iulie
  -- odată cu verificarea aritmetică; aici rămâne fiindcă e singurul loc unde
  -- serverul trebuie să știe pe ce documente o rescriere parțială minte.
  v_breakdown_types TEXT[] := ARRAY['oferta', 'anexa_spec'];
BEGIN
  SELECT dealership_id INTO v_dealership_id
    FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'Unauthorized: no dealership profile';
  END IF;

  SELECT id, customer_id, car_id INTO v_sale
    FROM public.sales
   WHERE id = p_sale_id
     AND dealership_id = v_dealership_id
     AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Vânzarea nu a fost găsită';
  END IF;

  IF p_contract_ids IS NULL OR array_length(p_contract_ids, 1) IS NULL THEN
    RETURN jsonb_build_object(
      'updated', '[]'::jsonb, 'skipped', '[]'::jsonb, 'blocked', '[]'::jsonb
    );
  END IF;

  FOR v_contract IN
    SELECT id, body_json, contract_number, customer_id, car_id, status,
           document_type, list_price_at_signing
      FROM public.contracts
     WHERE id = ANY(p_contract_ids)
       AND dealership_id = v_dealership_id
       AND deleted_at IS NULL
       AND customer_id = v_sale.customer_id
       AND (v_sale.car_id IS NULL OR car_id = v_sale.car_id)
       AND status IN ('generated', 'trimis', 'signed')
       FOR UPDATE
  LOOP
    -- Refuz explicit: rescrierea unei singure cifre din trei ar lăsa documentul
    -- să se contrazică pe hârtie.
    IF p_sale_price IS NOT NULL AND v_contract.document_type = ANY(v_breakdown_types) THEN
      v_blocked := v_blocked || jsonb_build_object(
        'contract_id',     v_contract.id,
        'contract_number', v_contract.contract_number,
        'document_type',   v_contract.document_type,
        'reason',          'Tipărește preț de listă, reducere și valoare de plată — '
                           || 'schimbarea doar a valorii de plată ar lăsa documentul '
                           || 'necoerent. Reemite documentul cu prețul nou.'
      );
      CONTINUE;
    END IF;

    v_new_body := public._update_chip_frozen_text(
      COALESCE(v_contract.body_json, '{}'::jsonb),
      p_field_changes
    );

    -- Nimic de schimbat nici în text, nici în coloană ⇒ sărit.
    IF v_new_body = COALESCE(v_contract.body_json, '{}'::jsonb) AND p_sale_price IS NULL THEN
      v_skipped := array_append(v_skipped, v_contract.id);
      CONTINUE;
    END IF;

    IF p_sale_price IS NULL THEN
      UPDATE public.contracts
         SET body_json = v_new_body
       WHERE id = v_contract.id
         AND dealership_id = v_dealership_id;
    ELSE
      -- Reducerea urmează prețul de listă înghețat pe document. Fără listă
      -- (documente create înaintea trigger-ului de poză) reducerea se lasă
      -- neatinsă: n-avem față de ce s-o măsurăm.
      v_new_discount := CASE
        WHEN v_contract.list_price_at_signing IS NULL THEN NULL
        ELSE greatest(0, v_contract.list_price_at_signing - p_sale_price)
      END;

      UPDATE public.contracts
         SET body_json  = v_new_body,
             sale_price = p_sale_price,
             discount   = COALESCE(v_new_discount, discount)
       WHERE id = v_contract.id
         AND dealership_id = v_dealership_id;
    END IF;

    INSERT INTO public.activity_log (
      dealership_id, user_id, action_type, entity_type, entity_id,
      customer_id, car_id, sale_id, description, metadata
    ) VALUES (
      v_dealership_id,
      auth.uid(),
      'contract_synced',
      'contracts',
      v_contract.id,
      v_contract.customer_id,
      v_contract.car_id,
      v_sale.id,
      format('Contract %s sincronizat cu vânzarea', v_contract.contract_number),
      jsonb_build_object(
        'sale_id', v_sale.id,
        'field_changes', p_field_changes,
        'sale_price', p_sale_price
      )
    );

    v_updated := array_append(v_updated, v_contract.id);
  END LOOP;

  RETURN jsonb_build_object(
    'updated', to_jsonb(v_updated),
    'skipped', to_jsonb(v_skipped),
    'blocked', v_blocked
  );
END;
$function$;

revoke all on function public.apply_contract_sync(uuid, jsonb, uuid[], numeric) from public, anon;
grant execute on function public.apply_contract_sync(uuid, jsonb, uuid[], numeric) to authenticated;
