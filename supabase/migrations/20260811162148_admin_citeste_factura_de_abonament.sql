-- ─────────────────────────────────────────────────────────────────────────────
-- Adminul poate CITI o factură de abonament întreagă — pentru şablonul aprobat.
--
-- De ce un RPC şi nu un SELECT: adminul nu e membru al firmei PRIMKRON, deci
-- RLS-ul obişnuit al facturilor nu-i dă rândul. Lista o are deja prin
-- `admin_facturile_abonamentelor`; aici e piesa pereche pentru O factură, cu
-- liniile ei, ca ecranul de tipărire să poată desena şablonul.
--
-- Pe lângă poza îngheţată de pe factură se întorc şi DOUĂ lucruri din firma
-- vie a platformei: capitalul social şi codul poştal — ele nu se îngheaţă pe
-- factură (aceeaşi limită, notată deja, o are şi previzualizarea dealerului).
-- ─────────────────────────────────────────────────────────────────────────────

create or replace function public.admin_factura_abonament(p_invoice_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_platforma record;
  v_factura jsonb;
  v_linii jsonb;
begin
  if not public.has_role(auth.uid(), 'saas_admin'::app_role) then
    raise exception 'Doar staff-ul Primkron poate vedea facturile de abonament.'
      using errcode = '42501';
  end if;

  select id, capital_social, postal_code into v_platforma
    from public.dealerships where is_platform;
  if not found then
    raise exception 'Firma PRIMKRON nu există în bază.' using errcode = 'no_data_found';
  end if;

  -- Doar facturile PLATFORMEI către abonaţi. Un id de factură de dealer,
  -- oricât de valid, nu trece de filtrele astea — RPC-ul nu e o uşă spre
  -- facturile chiriaşilor.
  select to_jsonb(f) into v_factura
    from public.invoices f
   where f.id = p_invoice_id
     and f.dealership_id = v_platforma.id
     and f.subscription_id is not null
     and f.deleted_at is null;
  if v_factura is null then
    raise exception 'Factura nu există sau nu e o factură de abonament.'
      using errcode = 'no_data_found';
  end if;

  select coalesce(jsonb_agg(to_jsonb(l) order by l.line_no), '[]'::jsonb) into v_linii
    from public.invoice_lines l
   where l.invoice_id = p_invoice_id;

  return jsonb_build_object(
    'factura', v_factura,
    'linii', v_linii,
    'capital_social', v_platforma.capital_social,
    'cod_postal', v_platforma.postal_code
  );
end;
$function$;
