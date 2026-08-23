-- Foaia dealerului nu mai afirmă ce nu poate dovedi.
--
-- ## Ce se vedea
--
-- În subsolul fiecărei facturi de abonament scria, necondiţionat:
--
--   „Factură transmisă în sistemul naţional RO e-Factura. Exemplarul original
--    este fişierul XML semnat de Ministerul Finanţelor, disponibil în SPV."
--
-- Nu e transmisă. `_emite_factura_abonament` scrie `anaf_status = 'draft'` şi
-- nimic din drumul abonamentelor nu trimite mai departe. Măsurat 23 aug 2026:
-- **0** facturi de platformă cu `anaf_status <> 'draft'`.
--
-- Comparaţie: pe colet scrie „predat curierului" din tipografie. Scrie la fel
-- şi când coletul e încă pe masă.
--
-- Cât timp foaia o vedea doar staff-ul Primkron, minciuna nu pleca nicăieri. De
-- ieri o vede DEALERUL, iar el o duce la contabil — care se duce să caute în SPV
-- un XML care nu există.
--
-- ## Şi capitalul social
--
-- `_emite_factura_abonament` ÎNGHEAŢĂ capitalul pe factură
-- (`supplier_capital_social`), aşa cum îngheaţă tot antetul. Numai că foaia îl
-- citea din firma VIE, nu de pe act — deci o factură din august, retipărită în
-- decembrie, arăta capitalul din decembrie. Exact ce spune regula casei:
-- **actul emis nu se rescrie**.
--
-- ## Ce se schimbă aici
--
-- Doar lista de câmpuri a foii dealerului creşte cu două rubrici, amândouă deja
-- îngheţate pe factură: `anaf_status` şi `supplier_capital_social`. Varianta de
-- admin (`admin_factura_abonament`) le dădea deja — ea trimite rândul întreg —
-- şi la fel previzualizarea. Deci ecranul le are pe toate trei drumurile.
--
-- `anaf_status` NU e o rubrică de casă ascunsă: e starea depunerii PROPRIEI lui
-- facturi. Are dreptul s-o ştie, şi din ea se scrie adevărul din subsol.

create or replace function public.factura_mea_de_abonament(p_invoice_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_platforma record;
  v_f         record;
  v_linii     jsonb;
begin
  if not public.can_manage_users(auth.uid()) then
    raise exception 'Doar patronul firmei vede facturile de abonament.'
      using errcode = '42501';
  end if;

  select id, capital_social, postal_code into v_platforma
    from public.dealerships where is_platform;
  if not found then
    raise exception 'Firma PRIMKRON nu există în bază.' using errcode = 'no_data_found';
  end if;

  select * into v_f from public._facturile_de_abonament_ale_firmei() f
   where f.id = p_invoice_id;
  if not found then
    raise exception 'Factura nu există sau nu e a firmei tale.'
      using errcode = 'no_data_found';
  end if;

  select coalesce(jsonb_agg(to_jsonb(l) order by l.line_no), '[]'::jsonb) into v_linii
    from public.invoice_lines l
   where l.invoice_id = p_invoice_id;

  return jsonb_build_object(
    'factura', jsonb_build_object(
      'id',                        v_f.id,
      'invoice_number',            v_f.invoice_number,
      'invoice_type',              v_f.invoice_type,
      'issue_date',                v_f.issue_date,
      'due_date',                  v_f.due_date,
      'paid_at',                   v_f.paid_at,
      'stripe_hosted_invoice_url', v_f.stripe_hosted_invoice_url,
      -- Starea depunerii la ANAF a PROPRIEI lui facturi. Din ea se scrie
      -- subsolul: „transmisă în e-Factura" doar când chiar a fost transmisă.
      'anaf_status',               v_f.anaf_status,
      'supplier_name',             v_f.supplier_name,
      'supplier_cui',              v_f.supplier_cui,
      'supplier_reg_com',          v_f.supplier_reg_com,
      'supplier_address',          v_f.supplier_address,
      'supplier_city',             v_f.supplier_city,
      'supplier_county',           v_f.supplier_county,
      'supplier_phone',            v_f.supplier_phone,
      'supplier_email',            v_f.supplier_email,
      'supplier_iban',             v_f.supplier_iban,
      'supplier_bank',             v_f.supplier_bank,
      'supplier_bank_accounts',    v_f.supplier_bank_accounts,
      -- Capitalul de pe ACT, nu din firma de azi.
      'supplier_capital_social',   v_f.supplier_capital_social,
      'customer_name',             v_f.customer_name,
      'customer_cui',              v_f.customer_cui,
      'customer_address',          v_f.customer_address,
      'customer_city',             v_f.customer_city,
      'customer_county',           v_f.customer_county,
      'customer_email',            v_f.customer_email,
      'total_without_vat',         v_f.total_without_vat,
      'vat_total',                 v_f.vat_total,
      'total_with_vat',            v_f.total_with_vat
    ),
    'linii', v_linii,
    'capital_social', v_platforma.capital_social,
    'cod_postal', v_platforma.postal_code
  );
end;
$function$;

comment on function public.factura_mea_de_abonament(uuid) is
  'Foaia A4 a unei facturi de abonament, dacă e a firmei celui care întreabă. Owner sau staff Primkron.';
