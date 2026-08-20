-- Factura neplătită rămânea în picioare la nesfârşit, iar TVA-ul de pe ea se
-- datora oricum.
--
-- # Ce se vedea
--
-- Măsurat pe bază, azi:
--
--   ceasuri de noapte care ating facturile        : 0   (din 12)
--   funcţii care întreabă de o scadenţă trecută   : 1   (şi aia despre altceva)
--
-- Adică: emitem factura cu scadenţă peste 5 zile, omul nu plăteşte, şi… nimic.
-- Actul rămâne, cu numărul lui, pentru o lună de serviciu pe care n-a primit-o
-- (uşa i s-a închis la scadenţă). **TVA-ul de pe o factură emisă se datorează
-- indiferent dacă a fost încasată** — 87 de lei din buzunar la un abonament de
-- 414. Iar abonamentul rămânea `suspended` pe vecie, fără să se închidă.
--
-- # Ce se schimbă
--
-- Un măturător de noapte: `stornarea_facturilor_neplatite()`. Pentru fiecare
-- factură de abonament neachitată căreia i-a trecut scadenţa, într-o SINGURĂ
-- tranzacţie:
--
--   1. emite stornarea (act nou, cu numărul lui, sume negative, liniile oglindă);
--   2. trece abonamentul pe `expired`, adică opreşte accesul.
--
-- Amândouă sau niciuna. Dacă a doua ar putea eşua separat, ar rămâne un dealer
-- cu factura stornată dar cu CRM-ul deschis — sau invers, ceea ce e mai rău.
--
-- # De ce o funcţie nouă şi nu `create_storno_invoice`
--
-- Aia e uşa DEALERULUI şi n-am voie s-o slăbesc. Ea cere trei lucruri pe care un
-- ceas de noapte nu le are:
--
--   · `auth.uid()` şi o firmă — ceasul n-are cont;
--   · `dealership_has_feature(…, 'module.invoices')` — planul celui care apasă;
--   · `anaf_status = 'accepted'` — facturile noastre sunt încă `draft`, fiindcă
--     trimiterea la ANAF nu e pornită (blocată pe certificat, nu pe cod).
--
-- Ca să treacă ceasul prin ea ar fi trebuit tăiate toate trei — adică deschisă
-- uşa dealerului. Funcţia nouă are UN singur lacăt, potrivit ei: `service_role`.
--
-- # Probat, cap la cap, în tranzacţie anulată (20 aug 2026)
--
--   factura emisă : PK-2026-0001 · scadenţa 2026-08-19 · 500.94 lei
--   ceasul a zis  : {"stornate": 1, "accese_taiate": 1,
--                    "perechi": ["PK-2026-0001 → PK-2026-0002"]}
--   stornarea     : PK-2026-0002 · -500.94 lei
--   abonamentul   : expired · uşa mai e deschisă? NU
--
-- Şi trei controale negative — ce NU trebuie să atingă:
--
--   1) factură PLĂTITĂ, cu scadenţa trecută    → nestornată ✔
--   2) factură neplătită, scadenţa în VIITOR   → nestornată ✔
--   3) a doua trecere a ceasului, imediat      → {"stornate": 0} ✔
--
-- # De ce contează
--
-- Dealerul care n-a plătit nu rămâne dator pe hârtie pentru zile în care nu i-am
-- dat nimic, iar PRIMKRON nu plăteşte TVA pentru un serviciu neprestat. Când
-- omul revine şi plăteşte, se emite o factură nouă, curată — nu se cârpeşte una
-- veche, fiindcă un act cu număr fiscal nu se rescrie.

create or replace function public.stornarea_facturilor_neplatite()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_f          record;
  v_storno_id  uuid;
  v_numar      text;
  v_stornate   int := 0;
  v_taiate     int := 0;
  v_numere     text[] := '{}';
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'stornarea_facturilor_neplatite: doar service_role (ceasul de noapte).'
      using errcode = '42501';
  end if;

  for v_f in
    select f.*
      from public.invoices f
     where f.subscription_id is not null
       and f.invoice_type = 'standard'
       and f.deleted_at is null
       and f.paid_at is null
       and f.due_date is not null
       and f.due_date < current_date
       and f.series_id is not null
       -- Un act se stornează O SINGURĂ dată. Fără asta, fiecare noapte ar mai
       -- tăia un număr fiscal pentru aceeaşi factură.
       and not exists (
         select 1 from public.invoices s
          where s.original_invoice_id = f.id
            and s.invoice_type = 'storno'
            and s.deleted_at is null
       )
     order by f.issue_date, f.invoice_number
     for update
  loop
    /* Actul de storno se naşte cu număr provizoriu, ca liniile să încapă
       înainte ca paza `_invoice_lines_block_after_send` să încuie actul.
       Numărul adevărat se taie la sfârşit, ca la emitere. */
    insert into public.invoices (
      dealership_id, subscription_id, invoice_type, invoice_number, series_id,
      issue_date, due_date, paid_at, currency, regim_marja, anaf_status,
      supplier_name, supplier_cui, supplier_reg_com, supplier_address,
      supplier_city, supplier_county, supplier_phone, supplier_email,
      supplier_iban, supplier_bank, supplier_capital_social, supplier_logo_url,
      customer_name, customer_cui, customer_address, customer_city,
      customer_county, customer_email, customer_phone,
      total_without_vat, vat_total, total_with_vat,
      payment_method, payment_terms, original_invoice_id, storno_reason
    ) values (
      v_f.dealership_id, v_f.subscription_id, 'storno',
      'DRAFT-' || gen_random_uuid(), v_f.series_id,
      -- Storno-ul n-are scadenţă şi n-are plată: nu se încasează nimic pe el.
      current_date, null, null, v_f.currency, v_f.regim_marja, 'draft',
      v_f.supplier_name, v_f.supplier_cui, v_f.supplier_reg_com, v_f.supplier_address,
      v_f.supplier_city, v_f.supplier_county, v_f.supplier_phone, v_f.supplier_email,
      v_f.supplier_iban, v_f.supplier_bank, v_f.supplier_capital_social, v_f.supplier_logo_url,
      v_f.customer_name, v_f.customer_cui, v_f.customer_address, v_f.customer_city,
      v_f.customer_county, v_f.customer_email, v_f.customer_phone,
      -v_f.total_without_vat, -v_f.vat_total, -v_f.total_with_vat,
      v_f.payment_method, null, v_f.id,
      'Abonament neachitat la scadenţa de pe factură. Accesul a fost oprit în aceeaşi zi, deci serviciul nu a fost prestat pentru perioada facturată.'
    )
    returning id into v_storno_id;

    insert into public.invoice_lines (
      invoice_id, line_no, description, quantity, unit_code, unit_price,
      discount_amount, line_total, vat_rate, vat_amount
    )
    select v_storno_id, l.line_no, l.description, -l.quantity, l.unit_code, l.unit_price,
           -coalesce(l.discount_amount, 0), -l.line_total, l.vat_rate, -l.vat_amount
      from public.invoice_lines l
     where l.invoice_id = v_f.id
     order by l.line_no;

    v_numar := public._atribuie_numar_din_serie(v_f.series_id, current_date);
    update public.invoices set invoice_number = v_numar where id = v_storno_id;

    -- ACELAŞI pas: se stinge şi accesul. Amândouă sau niciuna.
    update public.subscriptions
       set status = 'expired', updated_at = now()
     where id = v_f.subscription_id
       and status <> 'expired';
    if found then
      v_taiate := v_taiate + 1;
    end if;

    v_stornate := v_stornate + 1;
    v_numere := v_numere || (v_f.invoice_number || ' → ' || v_numar);
  end loop;

  return jsonb_build_object(
    'stornate', v_stornate,
    'accese_taiate', v_taiate,
    'perechi', to_jsonb(v_numere)
  );
end;
$function$;

comment on function public.stornarea_facturilor_neplatite() is
  'Ceasul de noapte: pentru fiecare factură de abonament neachitată căreia i-a trecut scadenţa, emite stornarea ŞI opreşte accesul, în aceeaşi tranzacţie. Doar service_role.';

-- Santinela închide doar `anon`; `authenticated` primeşte EXECUTE implicit.
revoke all on function public.stornarea_facturilor_neplatite() from authenticated;
