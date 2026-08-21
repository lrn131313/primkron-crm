-- „Se poate sterge" scria fereastra, iar baza refuza cu o eroare fara nume.
--
-- Ce se vedea
-- -----------
-- Deschizi fisa unui client, apesi „Sterge". Fereastra se uita si spune ca nu
-- e nimic in cale — lista de piedici e GOALA. Apesi butonul rosu si primesti:
--
--   update or delete on table "customers" violates foreign key constraint
--   "cars_sold_to_fkey" on table "cars"
--
-- Fara nume de masina, fara link, fara ce sa faci mai departe. Masurat pe baza
-- (22 aug 2026), in tranzactie anulata: fereastra a raspuns `[]`, stergerea a
-- fost oprita cu `23503`. Trei clienti din 14 sunt exact in situatia asta.
--
-- De ce se intampla
-- -----------------
-- Pe fisa masinii scrie CUI I-A FOST VANDUTA (rubrica `sold_to`). Legatura aia
-- e pusa pe „NO ACTION": baza refuza sa stearga un client cat timp o masina il
-- arata drept cumparator. Corect — dar `get_customer_delete_blockers`, functia
-- care aduna piedicile ca sa i le ARATE omului, nu se uita niciodata la ea.
--
-- Comparatie: usa e incuiata, dar lista de la intrare nu pomeneste incuietoarea.
-- Tragi de clanta si nu intelegi de ce nu cedeaza.
--
-- De ce n-a tipat paza
-- --------------------
-- `verifica-ce-pierzi-la-stergere.py` verifica daca numele MESEI apare in
-- textul functiei. `cars` apare de patru ori — dar numai ca `LEFT JOIN`
-- decorativ, ca sa scoata marca si modelul langa vanzare. Paza a vazut
-- cuvantul si s-a linistit. E ca si cum ai cauta in raport „frana" si te-ai
-- opri multumit — dar scria „lumina de frana".
-- Reparat in acelasi lot: paza cere acum si numele COLOANEI (`sold_to`).
--
-- Reparatia
-- ---------
-- Un al saptelea grup in lista de piedici: masinile trecute ca vandute acestui
-- client. Cu numele masinii, cu numarul de stoc si cu link spre fisa ei, ca
-- omul sa stie unde sa se duca.
--
-- Masinile din cos intra si ele: cheia straina le tine la fel de bine ca pe
-- cele vii, deci trebuie sa apara in lista. Zero in cos azi, dar lista trebuie
-- sa spuna adevarul, nu ce e comod.
--
-- De ce conteaza pentru dealer: cand nu poate sterge un client, afla DE CE si
-- unde sa apese — nu primeste un mesaj de baza de date pe care nu-l poate citi.

CREATE OR REPLACE FUNCTION public.get_customer_delete_blockers(p_customer_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_dealership_id UUID;
  v_customer_dealership UUID;
  v_blockers JSONB;
BEGIN
  SELECT dealership_id INTO v_dealership_id
  FROM public.profiles WHERE id = auth.uid();
  IF v_dealership_id IS NULL THEN
    RAISE EXCEPTION 'unauthorized' USING ERRCODE = '42501';
  END IF;

  SELECT dealership_id INTO v_customer_dealership
  FROM public.customers WHERE id = p_customer_id;
  IF v_customer_dealership IS NULL OR v_customer_dealership <> v_dealership_id THEN
    RAISE EXCEPTION 'customer not found' USING ERRCODE = '42501';
  END IF;

  WITH all_blockers AS (
    -- Sales (single row each)
    SELECT
      'sale'::text AS entity_type,
      s.id::text AS id,
      'Vânzare #' || COALESCE(SUBSTRING(s.id::text, 1, 8), 'fără număr') ||
        COALESCE(' · ' || NULLIF(ca.make || ' ' || ca.model, ' '), '') AS label,
      '/vanzari/' || s.id::text AS route,
      NULL::text AS hint,
      1 AS sort_group
    FROM public.sales s
    LEFT JOIN public.cars ca ON ca.id = s.car_id
    WHERE s.customer_id = p_customer_id AND s.deleted_at IS NULL

    UNION ALL

    -- Contracts via customer_id
    SELECT
      'contract'::text,
      ct.id::text,
      'Contract ' || COALESCE(ct.contract_number, ct.id::text) ||
        COALESCE(' · ' || NULLIF(ca2.make || ' ' || ca2.model, ' '), '') AS label,
      '/documente/' || ct.id::text,
      NULL::text,
      2
    FROM public.contracts ct
    LEFT JOIN public.cars ca2 ON ca2.id = ct.car_id
    WHERE ct.customer_id = p_customer_id AND ct.deleted_at IS NULL

    UNION ALL

    -- Invoices (skip soft-deleted)
    SELECT
      'invoice'::text,
      i.id::text,
      'Factură ' || COALESCE(i.invoice_number, i.id::text) AS label,
      '/facturi/' || i.id::text,
      NULL::text,
      3
    FROM public.invoices i
    WHERE i.customer_id = p_customer_id
      AND i.deleted_at IS NULL

    UNION ALL

    -- Scheduled test drives only
    SELECT
      'test_drive'::text,
      td.id::text,
      'Test drive' ||
        COALESCE(' · ' || TO_CHAR(td.test_drive_date, 'DD Mon YYYY'), '') ||
        COALESCE(' · ' || NULLIF(ca3.make || ' ' || ca3.model, ' '), '') AS label,
      '/test-drive/' || td.id::text,
      CASE
        WHEN (SELECT COUNT(*) FROM public.contract_attachments ca_att WHERE ca_att.test_drive_id = td.id) > 0
          THEN 'are documente atașate — șterge-le întâi din pagina test drive'
        ELSE NULL
      END,
      4
    FROM public.test_drives td
    LEFT JOIN public.cars ca3 ON ca3.id = td.car_id
    WHERE td.customer_id = p_customer_id AND td.status = 'scheduled'

    UNION ALL

    -- Active reservations
    SELECT
      'reservation'::text,
      r.id::text,
      'Rezervare activă' ||
        COALESCE(' · ' || NULLIF(ca4.make || ' ' || ca4.model, ' '), '') AS label,
      '/masini/' || r.car_id::text,
      'eliberează rezervarea din pagina mașinii întâi',
      5
    FROM public.car_reservations r
    LEFT JOIN public.cars ca4 ON ca4.id = r.car_id
    WHERE r.reserved_by = p_customer_id AND r.released_at IS NULL

    UNION ALL

    -- Active tasks
    SELECT
      'task'::text,
      t.id::text,
      'Sarcină' ||
        COALESCE(' · ' || NULLIF(t.title, ''), '') AS label,
      '/sarcini/' || t.id::text,
      NULL::text,
      6
    FROM public.tasks t
    WHERE t.related_customer_id = p_customer_id
      AND t.status IN ('pending', 'in_progress', 'overdue')

    UNION ALL

    -- Mașini trecute ca vândute acestui client (`cars.sold_to`).
    -- Cheia străină e `NO ACTION`: baza refuză ștergerea clientului cât timp o
    -- mașină îl arată drept cumpărător. Până azi blocajul exista, dar nu apărea
    -- nicăieri — omul primea `23503` brut. Mașinile din coș intră și ele:
    -- cheia le ține la fel de bine ca pe cele vii.
    SELECT
      'car'::text,
      ca5.id::text,
      'Mașină vândută acestui client · ' ||
        COALESCE(NULLIF(TRIM(ca5.make || ' ' || ca5.model), ''), 'fără marcă') ||
        COALESCE(' · ' || NULLIF(ca5.stock_number, ''), '') ||
        CASE WHEN ca5.deleted_at IS NOT NULL THEN ' · (în coș)' ELSE '' END AS label,
      '/masini/' || ca5.id::text,
      'schimbă cumpărătorul din pagina mașinii întâi',
      7
    FROM public.cars ca5
    WHERE ca5.sold_to = p_customer_id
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
