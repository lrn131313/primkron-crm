-- 🟥 Lista facturilor de abonament isi facea propriile socoteli.
--
-- Ce se vedea: nimic, inca. De aia e periculos.
--
-- Lista (`admin_facturile_abonamentelor`) scria de mana `price_ron * 0.21` si
-- `price_ron * 1.21`, si lua numele dealerului direct din `dealerships`.
-- Factura adevarata (`_compune_factura_abonament`) ia numele din POZA de la
-- plata (`subscriptions.billing_snapshot`), nu din fisa de azi.
--
-- Deci: un dealer isi schimba denumirea dupa ce a platit ⇒ in lista scrie
-- numele NOU, pe factura iese numele VECHI. Omul din staff apasa pe un rand si
-- primeste un document cu alt client pe el. Iar cota de TVA era scrisa in PATRU
-- locuri (de doua ori in lista, o data in calcul, o data ca `vat_rate` pe
-- linie): la prima schimbare de cota, trei se schimba si una ramane.
--
-- Comparatie: doi casieri care socotesc acelasi bon, fiecare cu creionul lui.
--
-- Reparatia: lista cheama ACELASI calcul care scrie factura. Un singur casier.
--
-- Masurat inainte de schimbare, pe cele 12 abonamente vii: nicio diferenta azi
-- (o singura firma are poza, si se potriveste). Adica reparam inainte sa doara.
--
-- ⚠️ `dealer` din lista arata de acum numele care va ajunge PE FACTURA, nu cel
-- din fisa. Asta e si rostul: vezi ce emiti.
--
-- Probat dupa reparatie:
--   ✅ staff Primkron → 12 randuri, 395 + 82,95 = 477,95
--   🟥 patron de dealer → 42501 „Doar staff-ul Primkron poate vedea facturile"
--   🟥 anonim          → 42501 „permission denied for function"

create or replace function public.admin_facturile_abonamentelor()
returns table(
  subscription_id uuid, dealer text, plan text,
  baza_ron numeric, tva_ron numeric, total_ron numeric,
  perioada_start date, perioada_end date,
  invoice_id uuid, invoice_number text, anaf_status text, emisa_la date
)
language plpgsql
stable
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if not public.has_role(auth.uid(), 'saas_admin'::public.app_role) then
    raise exception 'Doar staff-ul Primkron poate vedea facturile de abonament.'
      using errcode = '42501';
  end if;

  return query
  select s.id,
         (c.calc ->> 'customer_name')::text,
         (c.calc ->> 'plan')::text,
         (c.calc ->> 'baza')::numeric,
         (c.calc ->> 'tva')::numeric,
         (c.calc ->> 'total')::numeric,
         s.current_period_start::date,
         s.current_period_end::date,
         f.id,
         f.invoice_number,
         f.anaf_status,
         f.issue_date
    from public.subscriptions s
    join public.dealerships d on d.id = s.dealership_id
    cross join lateral (select public._compune_factura_abonament(s.id) as calc) c
    left join public.invoices f
      on f.subscription_id = s.id
     and f.invoice_type = 'standard'
     and f.deleted_at is null
     and date_trunc('month', f.issue_date::timestamp) = date_trunc('month', now()::timestamp)
   where s.status in ('active', 'grace')
     and not d.is_platform
   order by 2;
end;
$function$;

comment on function public.admin_facturile_abonamentelor() is
  'Lista abonamentelor de facturat. Sumele si numele clientului vin din `_compune_factura_abonament` — ACELASI calcul care scrie factura, ca lista sa nu arate altceva decat documentul.';

revoke all on function public.admin_facturile_abonamentelor() from public, anon;
grant execute on function public.admin_facturile_abonamentelor() to authenticated, service_role;
