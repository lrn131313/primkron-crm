/* Ciorna de factură a dealerului îngheaţă TOATE conturile bancare.
 *
 * ## Ce se vedea
 *
 * Poza furnizorului lua `bank_accounts -> 0` — primul cont din listă. Un dealer
 * cu două conturi (Gold Test are două, PRIMKRON are două) tipărea unul singur.
 * Cine plăteşte prin cealaltă bancă face un transfer inter-bancar degeaba.
 *
 * Ownerul, 20 aug 2026: „Pe factura vor aparea ambele conturi bancare."
 *
 * ## Ce se schimbă
 *
 * Trei rânduri, de două ori (ciorna proformă şi ciorna finală): lista întreagă
 * intră în `supplier_bank_accounts`. `supplier_iban`/`supplier_bank` rămân
 * scrise ca până acum — le citesc facturile vechi şi XML-ul e-Factura, iar un
 * act emis nu se rescrie.
 *
 * Restul funcţiei e neatins: corpul de mai jos e chiar cel viu din bază,
 * verificat prin amprentă (`md5(prosrc)`), nu recopiat din memorie.
 */
CREATE OR REPLACE FUNCTION public.auto_generate_deal_drafts()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_contract_id UUID;
  v_customer_name TEXT;
  v_dealer_name TEXT;
  v_dealer_cui TEXT;
  v_furnizor RECORD;
  v_actor UUID;
  v_cota NUMERIC;
  v_total NUMERIC;
  v_baza NUMERIC;
  v_tva NUMERIC;
  v_invoice_id UUID;
  v_descriere TEXT;
  v_vin TEXT;
  v_marja BOOLEAN := false;
  v_note TEXT := NULL;
  v_e_nou BOOLEAN := (TG_OP = 'INSERT');
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.dealership_id IS DISTINCT FROM OLD.dealership_id THEN
    RAISE EXCEPTION 'auto_generate_deal_drafts: dealership_id is immutable on sales (got % → %)',
      OLD.dealership_id, NEW.dealership_id
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  v_actor := COALESCE(auth.uid(), NEW.agent_id);

  -- 🟥 Descrierea NU se mai compune aici. O singură funcţie o scrie, pentru
  -- amândouă căile — vezi migrarea `descrierea_masinii_pe_factura`.
  SELECT c.vin INTO v_vin FROM public.cars c WHERE c.id = NEW.car_id;

  -- 🟥 Aici se uita DOAR la bifa maşinii. Măsurat pe 18 aug 2026: firma putea
  -- fi NEPLĂTITOARE de TVA (`dealerships.vat_payer = false`) şi ciorna ieşea
  -- oricum cu 21% — art. 310 alin. (10) lit. b) interzice asta. Coloana
  -- `vat_payer` nu era citită nicăieri în facturare.
  --
  -- Hotărârea stă acum într-un singur loc, din care beau amândouă căile —
  -- declanşatorul ăsta şi ecranul.
  SELECT r.cota, r.regim_marja, r.mentiune
    INTO v_cota, v_marja, v_note
    FROM public.regimul_de_tva_al_facturii(NEW.dealership_id, NEW.car_id) r;

  v_descriere := COALESCE(
    NULLIF(TRIM(public.descrierea_masinii_pe_factura(NEW.car_id)), ''),
    'Autovehicul');

  -- Suma vânzării e în EURO; factura o preia ca atare și declară `currency='EUR'`.
  v_total := ROUND(COALESCE(NEW.sale_price, 0), 2);

  IF v_cota = 0 THEN
    -- Ori regimul marjei, ori firmă neplătitoare: în amândouă cazurile pe
    -- factura clientului NU apare TVA, iar menţiunea obligatorie e deja pusă
    -- în `v_note` de funcţia de regim. La marjă, taxa e socoteala dealerului
    -- cu statul şi se arată pe ecranele lui, nu aici.
    v_baza := v_total;
    v_tva  := 0;
  ELSE
    -- Baza și taxa DIN total, ca `bază + taxă = total` exact — regula BR-CO-15.
    v_baza := ROUND(v_total / (1 + v_cota / 100), 2);
    v_tva  := v_total - v_baza;
  END IF;

  -- ── Deal → castigat (won): contract draft + factură proformă ──
  IF NEW.status IN ('castigat', 'waiting_payment')
     AND (v_e_nou OR OLD.status NOT IN ('castigat', 'waiting_payment', 'preparation',
                             'documents', 'ready', 'pregatire_livrare',
                             'delivered', 'livrat'))
  THEN
    IF NEW.contract_id IS NULL AND NEW.car_id IS NOT NULL
       AND NOT EXISTS (
         SELECT 1 FROM public.contracts
          WHERE car_id = NEW.car_id AND document_type = 'cvc_cadru' AND deleted_at IS NULL
       )
    THEN
      INSERT INTO public.contracts (
        dealership_id, customer_id, car_id, document_type, sale_price, status, created_by
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.car_id, 'cvc_cadru',
        COALESCE(NEW.sale_price, 0), 'draft', v_actor
      )
      RETURNING id INTO v_contract_id;

      UPDATE public.sales SET contract_id = v_contract_id WHERE id = NEW.id;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM public.invoices WHERE sale_id = NEW.id AND invoice_type = 'proforma'
    ) THEN
      SELECT COALESCE(NULLIF(company_name, ''), CONCAT_WS(' ', first_name, last_name), 'N/A')
      INTO v_customer_name FROM public.customers WHERE id = NEW.customer_id;
      -- 🟥 Aici se luau DOAR numele şi CUI-ul. Măsurat pe 18 aug 2026: 19 din
      -- 23 de facturi n-aveau adresa, IBAN-ul, reg. com., telefonul sau
      -- e-mailul furnizorului — blocul „Furnizor" de pe hârtie ieşea aproape
      -- gol, iar ANAF respinge o factură fără adresa vânzătorului
      -- (`BR-RO-080/090`).
      --
      -- Se ia acum TOATĂ poza, o dată. Sigla şi capitalul social intră şi ele:
      -- se citeau din firma VIE la fiecare deschidere, deci o factură din iunie
      -- se retipărea în decembrie cu cifra şi sigla de ACUM.
      SELECT d.company_name, d.cui, d.reg_commerce, d.address, d.city, d.county,
             d.phone, d.email, d.capital_social,
             (d.bank_accounts -> 0 ->> 'iban')      AS iban,
             (d.bank_accounts -> 0 ->> 'bank_name') AS banca,
             -- 🟥 ŞI lista întreagă: ownerul a cerut ca pe factură să apară
             -- toate conturile, nu doar primul. Cele două rubrici de mai sus
             -- rămân pentru facturile vechi şi pentru XML-ul e-Factura.
             d.bank_accounts                        AS conturi,
             (SELECT s.logo_url FROM public.dealership_settings s
               WHERE s.dealership_id = d.id)        AS logo_url
        INTO v_furnizor
        FROM public.dealerships d WHERE d.id = NEW.dealership_id;

      v_dealer_name := v_furnizor.company_name;
      v_dealer_cui  := v_furnizor.cui;

      INSERT INTO public.invoices (
        dealership_id, customer_id, sale_id, invoice_type, invoice_number,
        anaf_status, customer_name, supplier_name, supplier_cui, currency,
        supplier_reg_com, supplier_address, supplier_city, supplier_county,
        supplier_iban, supplier_bank, supplier_bank_accounts, supplier_phone, supplier_email,
        supplier_capital_social, supplier_logo_url,
        total_without_vat, vat_total, total_with_vat, created_by, regim_marja, notes
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.id, 'proforma',
        'DRAFT-' || gen_random_uuid()::text,
        'draft', v_customer_name, v_dealer_name, v_dealer_cui,
        'EUR',
        v_furnizor.reg_commerce, v_furnizor.address, v_furnizor.city, v_furnizor.county,
        v_furnizor.iban, v_furnizor.banca, v_furnizor.conturi, v_furnizor.phone, v_furnizor.email,
        v_furnizor.capital_social, v_furnizor.logo_url,
        v_baza, v_tva, v_total, v_actor, v_marja, v_note
      )
      RETURNING id INTO v_invoice_id;

      INSERT INTO public.invoice_lines (
        invoice_id, line_no, description, quantity, unit_code,
        unit_price, vat_rate, line_total, vat_amount, vin
      ) VALUES (
        v_invoice_id, 1, v_descriere, 1, 'BUC', v_baza, v_cota, v_baza, v_tva, v_vin
      );
    END IF;
  END IF;

  -- ── Deal → livrat/delivered: factura finală ──
  IF NEW.status IN ('livrat', 'delivered')
     AND (v_e_nou OR OLD.status NOT IN ('livrat', 'delivered'))
  THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.invoices WHERE sale_id = NEW.id AND invoice_type = 'standard'
    ) THEN
      SELECT COALESCE(NULLIF(company_name, ''), CONCAT_WS(' ', first_name, last_name), 'N/A')
      INTO v_customer_name FROM public.customers WHERE id = NEW.customer_id;
      -- 🟥 Aici se luau DOAR numele şi CUI-ul. Măsurat pe 18 aug 2026: 19 din
      -- 23 de facturi n-aveau adresa, IBAN-ul, reg. com., telefonul sau
      -- e-mailul furnizorului — blocul „Furnizor" de pe hârtie ieşea aproape
      -- gol, iar ANAF respinge o factură fără adresa vânzătorului
      -- (`BR-RO-080/090`).
      --
      -- Se ia acum TOATĂ poza, o dată. Sigla şi capitalul social intră şi ele:
      -- se citeau din firma VIE la fiecare deschidere, deci o factură din iunie
      -- se retipărea în decembrie cu cifra şi sigla de ACUM.
      SELECT d.company_name, d.cui, d.reg_commerce, d.address, d.city, d.county,
             d.phone, d.email, d.capital_social,
             (d.bank_accounts -> 0 ->> 'iban')      AS iban,
             (d.bank_accounts -> 0 ->> 'bank_name') AS banca,
             -- 🟥 ŞI lista întreagă: ownerul a cerut ca pe factură să apară
             -- toate conturile, nu doar primul. Cele două rubrici de mai sus
             -- rămân pentru facturile vechi şi pentru XML-ul e-Factura.
             d.bank_accounts                        AS conturi,
             (SELECT s.logo_url FROM public.dealership_settings s
               WHERE s.dealership_id = d.id)        AS logo_url
        INTO v_furnizor
        FROM public.dealerships d WHERE d.id = NEW.dealership_id;

      v_dealer_name := v_furnizor.company_name;
      v_dealer_cui  := v_furnizor.cui;

      INSERT INTO public.invoices (
        dealership_id, customer_id, sale_id, invoice_type, invoice_number,
        anaf_status, customer_name, supplier_name, supplier_cui, currency,
        supplier_reg_com, supplier_address, supplier_city, supplier_county,
        supplier_iban, supplier_bank, supplier_bank_accounts, supplier_phone, supplier_email,
        supplier_capital_social, supplier_logo_url,
        total_without_vat, vat_total, total_with_vat, created_by, regim_marja, notes
      ) VALUES (
        NEW.dealership_id, NEW.customer_id, NEW.id, 'standard',
        'DRAFT-' || gen_random_uuid()::text,
        'draft', v_customer_name, v_dealer_name, v_dealer_cui,
        'EUR',
        v_furnizor.reg_commerce, v_furnizor.address, v_furnizor.city, v_furnizor.county,
        v_furnizor.iban, v_furnizor.banca, v_furnizor.conturi, v_furnizor.phone, v_furnizor.email,
        v_furnizor.capital_social, v_furnizor.logo_url,
        v_baza, v_tva, v_total, v_actor, v_marja, v_note
      )
      RETURNING id INTO v_invoice_id;

      INSERT INTO public.invoice_lines (
        invoice_id, line_no, description, quantity, unit_code,
        unit_price, vat_rate, line_total, vat_amount, vin
      ) VALUES (
        v_invoice_id, 1, v_descriere, 1, 'BUC', v_baza, v_cota, v_baza, v_tva, v_vin
      );
    END IF;
  END IF;

  -- ── Deal → pierdut/cancelled: anulează ciornele ──
  IF NOT v_e_nou
     AND NEW.status IN ('pierdut', 'cancelled')
     AND OLD.status NOT IN ('pierdut', 'cancelled')
  THEN
    IF NEW.contract_id IS NOT NULL THEN
      UPDATE public.contracts SET status = 'cancelled'
      WHERE id = NEW.contract_id AND status = 'draft';
    END IF;
    UPDATE public.invoices SET anaf_status = 'cancelled'
    WHERE sale_id = NEW.id AND anaf_status = 'draft';
  END IF;

  RETURN NEW;
END;
$function$;
