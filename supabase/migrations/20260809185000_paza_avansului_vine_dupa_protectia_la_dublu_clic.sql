-- Paza avansului se mută DUPĂ protecţia la dublu-clic.
--
-- Ce se vedea: o factură finală deja emisă, pe un dosar unde cineva a şters
-- între timp stornul avansului. Omul apasă din nou „Emite" şi citeşte
-- „Stornează întâi factura de avans …" — un sfat care nu are ce rezolva,
-- fiindcă factura ARE deja număr. Răspunsul corect e „Factura are deja
-- numărul X".
--
-- Comparaţie: dacă uşa e deja încuiată, portarul îţi spune „e încuiată", nu
-- „mai întâi stinge lumina în hol".
--
-- Ordinea corectă a întrebărilor e de la cea despre document către cea despre
-- dosar: e proformă? are deja număr? abia apoi — mai e vreun avans nestornat?
--
-- Niciun număr fiscal nu se consumă în plus: ambele verificări stau înaintea
-- lui `_atribuie_numar_din_serie` (funcţia care taie numărul din serie).
--
-- Probat pe date de probă, în tranzacţie anulată (9 aug 2026):
--   NEGATIV: oprit → „Stornează întâi factura de avans PROBA-AVANS-0001…"
--   Serie după oprire: 2 → 2 (NECONSUMAT)
--   POZITIV: după storno a primit numărul PKR-2026-0003
--   Serie după emitere: 2 → 3, apoi 3 → 2 la anulare (nimic ars)

do $$
declare
  v_def text;
  v_bloc constant text :=
$bloc$  -- Întâi stornul avansului, apoi factura finală (owner, 9 aug 2026).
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
  END IF;$bloc$;
  v_deja_emisa constant text :=
$deja$  IF v_factura.invoice_number IS NOT NULL
     AND v_factura.invoice_number <> ''
     AND v_factura.invoice_number !~ '^(DRAFT|TEST-LIVE)-' THEN
    RAISE EXCEPTION 'Factura are deja numărul %. Un număr atribuit nu se schimbă.',
      v_factura.invoice_number
      USING ERRCODE = 'check_violation';
  END IF;$deja$;
begin
  select pg_get_functiondef(p.oid) into v_def
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'emite_factura';

  if v_def is null then
    raise exception 'emite_factura nu există';
  end if;
  if position(E'\n\n' || v_bloc in v_def) = 0 then
    raise exception 'Blocul de mutat nu s-a găsit exact. Opresc.';
  end if;
  if position(v_deja_emisa in v_def) = 0 then
    raise exception 'Protecţia la dublu-clic nu s-a găsit. Opresc.';
  end if;

  -- Scot blocul de unde e, împreună cu rândul gol dinaintea lui...
  v_def := replace(v_def, E'\n\n' || v_bloc, '');
  -- ...şi îl pun după protecţia la dublu-clic.
  v_def := replace(v_def, v_deja_emisa, v_deja_emisa || E'\n\n' || v_bloc);

  execute v_def;
end $$;
