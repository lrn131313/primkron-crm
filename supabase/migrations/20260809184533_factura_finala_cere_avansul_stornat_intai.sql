-- Factura finală nu se emite cât timp există un avans nestornat.
--
-- Decizie owner, 9 aug 2026. Contabilul a cerut ordinea asta:
--   „Cel mai simplu este să stornezi factura/facturile de avans încasate, iar
--    după această operaţiune să facturezi final valoarea autoturismului."
--
-- Owner a ales DOUĂ butoane separate, ca să aibă control. Preţul controlului e
-- că pasul 1 se poate uita — iar atunci clientul primeşte două facturi pentru
-- aceiaşi bani: avansul, nestornat, plus factura finală pe toată valoarea.
--
-- Paza nu ia controlul înapoi: îi cere doar să facă paşii în ordinea pe care a
-- stabilit-o el însuşi.
--
-- 🟥 Stă în BAZĂ, nu într-un avertisment pe ecran. Un mesaj se ocoleşte
-- reîncărcând pagina; o gardă aici, nu. Şi contează dublu, fiindcă
-- `emite_factura` CONSUMĂ un număr fiscal real — o greşeală prinsă după nu se
-- mai poate şterge, se stornează.
--
-- Ca la înlocuirea de la menţiunea marjei: funcţia are peste 100 de linii din
-- care se schimbă două locuri. Se face prin înlocuire pe definiţia vie, cu
-- gardă — o înlocuire care nu găseşte ancora ar reuşi în tăcere.

do $$
declare
  v_def text;
  v_ancora constant text :=
$ancora$  IF v_factura.invoice_type = 'proforma' THEN
    RAISE EXCEPTION 'Proforma nu este document fiscal și nu primește număr din seria de facturi.'
      USING ERRCODE = 'check_violation';
  END IF;$ancora$;
  v_paza constant text :=
$paza$  IF v_factura.invoice_type = 'proforma' THEN
    RAISE EXCEPTION 'Proforma nu este document fiscal și nu primește număr din seria de facturi.'
      USING ERRCODE = 'check_violation';
  END IF;

  -- Întâi stornul avansului, apoi factura finală (owner, 9 aug 2026).
  IF v_factura.invoice_type = 'standard' AND v_factura.sale_id IS NOT NULL THEN
    SELECT string_agg(a.invoice_number, ', ' ORDER BY a.invoice_number)
      INTO v_avansuri_nestornate
      FROM public.invoices a
     WHERE a.sale_id = v_factura.sale_id
       AND a.invoice_type = 'advance'
       AND a.deleted_at IS NULL
       AND a.invoice_number IS NOT NULL
       AND a.invoice_number !~ '^(DRAFT|TEST-LIVE)-'
       AND NOT EXISTS (
         SELECT 1 FROM public.invoices s
          WHERE s.original_invoice_id = a.id
            AND s.invoice_type = 'storno'
            AND s.deleted_at IS NULL
       );

    IF v_avansuri_nestornate IS NOT NULL THEN
      RAISE EXCEPTION
        'Stornează întâi factura de avans %. Altfel clientul e facturat de două ori pentru aceiaşi bani.',
        v_avansuri_nestornate
        USING ERRCODE = 'check_violation',
              HINT = 'Factura finală se emite pe toată valoarea, după ce avansul a fost stornat integral.';
    END IF;
  END IF;$paza$;
  v_declaratie_veche constant text := '  v_curs          NUMERIC;';
  v_declaratie_noua  constant text := '  v_curs          NUMERIC;' || E'\n' || '  v_avansuri_nestornate TEXT;';
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'emite_factura';

  if v_def is null then
    raise exception 'emite_factura nu există';
  end if;
  if position(v_ancora in v_def) = 0 then
    raise exception 'Ancora (blocul proforma) nu s-a găsit. Verifică funcţia înainte de a reaplica.';
  end if;
  if position(v_declaratie_veche in v_def) = 0 then
    raise exception 'Blocul DECLARE nu arată cum mă aşteptam. Opresc.';
  end if;
  if position('v_avansuri_nestornate' in v_def) > 0 then
    raise exception 'Paza pare deja pusă. Opresc, ca să nu o dublez.';
  end if;

  v_def := replace(v_def, v_declaratie_veche, v_declaratie_noua);
  v_def := replace(v_def, v_ancora, v_paza);
  execute v_def;
end $$;
