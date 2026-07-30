-- Numărul de stoc al mașinilor: seria lipsea la fiecare dealer nou.
--
-- # Ce se vedea
--
-- La un dealer nou, TOATE mașinile primeau același număr de stoc: `STK00001`.
-- Nu „niciun număr" — același număr, la infinit.
--
-- # De ce
--
-- Declanșatorul care pregătește un dealership nou (`create_default_document_series`)
-- semăna cinci serii — antecontract, contract, factura, chitanta, proces_verbal —
-- dintre care NICIUNA nu e citită de nimeni: documentele își iau numărul din
-- `generate_contract_number`, facturile din `invoice_series` (seria declarată la
-- ANAF). Singura serie care chiar numerotează ceva, `stock_number`, nu era
-- semănată.
--
-- Iar `next_stock_number` avea, pentru cazul „nu există seria", o valoare de
-- rezervă scrisă în cod: `RETURN 'STK00001'`. Deci nu se plângea nimeni — ieșea
-- pur și simplu același număr de fiecare dată.
--
-- Măsurat înainte de reparație: 5 din 7 dealershipuri n-aveau seria.
--
-- # Ce se schimbă
--
-- 1. Dealerii noi primesc seria `stock_number` (STK, de la 1, pe 5 cifre) — și
--    NUMAI pe ea. Cele cinci serii moarte nu se mai seamănă; cele existente
--    rămân, sunt inofensive și nu se mai văd nicăieri în interfață.
-- 2. Cei cinci dealeri fără serie o primesc acum, pornită DUPĂ cel mai mare
--    număr STK pe care îl are deja o mașină de-a lor — altfel primul număr nou
--    s-ar ciocni de unul vechi.
-- 3. `next_stock_number` nu mai are valoare de rezervă: dacă seria lipsește, o
--    creează și continuă. O rezervă care întoarce mereu aceeași valoare nu e o
--    plasă de siguranță, e un bug tăcut.
--
-- Dovedit live, într-o tranzacție anulată, cu jetonul unui utilizator real:
--   apel 1 → STK00001 · apel 2 → STK00002
--   după ștergerea seriei (dealer vechi) → STK00001, apoi STK00002

CREATE OR REPLACE FUNCTION public.create_default_document_series()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  -- Doar seria care chiar numerotează ceva. Vezi comentariul migrației.
  INSERT INTO public.document_series (dealership_id, document_type, prefix, next_number, padding)
  VALUES (NEW.id, 'stock_number', 'STK', 1, 5)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$function$;

-- Backfill: fiecare dealership fără serie de stoc primește una, pornită după
-- cel mai mare număr STK deja folosit de mașinile lui.
INSERT INTO public.document_series (dealership_id, document_type, prefix, next_number, padding)
SELECT d.id,
       'stock_number',
       'STK',
       COALESCE(
         (SELECT MAX(CAST(SUBSTRING(c.stock_number FROM '^STK([0-9]+)$') AS INTEGER))
            FROM public.cars c
           WHERE c.dealership_id = d.id
             AND c.stock_number ~ '^STK[0-9]+$'),
         0
       ) + 1,
       5
FROM public.dealerships d
WHERE NOT EXISTS (
  SELECT 1 FROM public.document_series s
   WHERE s.dealership_id = d.id AND s.document_type = 'stock_number'
);

CREATE OR REPLACE FUNCTION public.next_stock_number(p_dealership_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_prefix text;
  v_number int;
  v_padding int;
BEGIN
  -- Apelantul trebuie să fie din dealershipul cerut.
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND dealership_id = p_dealership_id
  ) THEN
    RAISE EXCEPTION 'Unauthorized: user does not belong to this dealership';
  END IF;

  -- Un singur pas: blochează rândul, crește numărul, îl întoarce pe cel vechi.
  UPDATE public.document_series
     SET next_number = next_number + 1,
         updated_at = now()
   WHERE dealership_id = p_dealership_id
     AND document_type = 'stock_number'
  RETURNING prefix, next_number - 1, padding
    INTO v_prefix, v_number, v_padding;

  IF NOT FOUND THEN
    -- Seria lipsește (dealer făcut înainte de reparație). Se CREEAZĂ, nu se
    -- întoarce o valoare de rezervă: vechiul `RETURN 'STK00001'` dădea același
    -- număr la fiecare mașină, fără ca cineva să se plângă.
    INSERT INTO public.document_series (dealership_id, document_type, prefix, next_number, padding)
    VALUES (
      p_dealership_id,
      'stock_number',
      'STK',
      COALESCE(
        (SELECT MAX(CAST(SUBSTRING(c.stock_number FROM '^STK([0-9]+)$') AS INTEGER))
           FROM public.cars c
          WHERE c.dealership_id = p_dealership_id
            AND c.stock_number ~ '^STK[0-9]+$'),
        0
      ) + 2,
      5
    )
    RETURNING prefix, next_number - 1, padding
      INTO v_prefix, v_number, v_padding;
  END IF;

  RETURN v_prefix || lpad(v_number::text, v_padding, '0');
END;
$function$;
