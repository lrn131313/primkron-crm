-- Lista de administrare arăta numărul facturii, dar nu şi dacă a intrat vreun
-- ban pe ea.
--
-- # Ce se vedea
--
-- Ecranul „Facturi abonamente" scria, lângă fiecare dealer, doar atât:
--
--     PK-2026-0007   ·   ANAF şi mailul: urmează
--
-- Adică „factura EXISTĂ". Nu şi cine e restant, nu şi cui i se închide uşa
-- mâine — singurul lucru după care staff-ul poate suna pe cineva înainte să fie
-- prea târziu.
--
-- # Ce se schimbă
--
-- Trei coloane, luate din ACT, nu ghicite: ziua scadenţei, dacă s-a plătit, şi
-- adresa la care omul poate plăti. Acum ecranul arată „Achitată" sau
-- „Scadentă 25 aug", iar staff-ul ştie pe cine sună.
--
-- ⚠️ `drop function` înainte de `create or replace`: se schimbă lista de
-- coloane întoarse, iar Postgres nu lasă o funcţie care întoarce tabel să-şi
-- schimbe forma prin `replace`.
--
-- # De ce contează
--
-- Aici e şi singurul loc în care se vede că emiterea automată a picat: dacă
-- vestitorul Stripe n-a putut emite (n-avem serie fiscală, fişa firmei e
-- incompletă), dealerul apare în listă FĂRĂ factură. Vezi
-- [[feedback_esecul_scris_ca_numar_nu_e_esec]] — până când clopoţelul ownerului
-- capătă expeditor, ecranul ăsta e paza.

drop function if exists public.admin_facturile_abonamentelor();

create or replace function public.admin_facturile_abonamentelor()
returns table(
  subscription_id uuid, dealer text, plan text,
  baza_ron numeric, tva_ron numeric, total_ron numeric,
  perioada_start date, perioada_end date,
  invoice_id uuid, invoice_number text, anaf_status text, emisa_la date,
  scadenta date, platita boolean, link_de_plata text
)
language plpgsql
stable security definer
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
         f.issue_date,
         f.due_date,
         (f.paid_at is not null),
         f.stripe_hosted_invoice_url
    from public.subscriptions s
    join public.dealerships d on d.id = s.dealership_id
    cross join lateral (select public._compune_factura_abonament(s.id) as calc) c
    left join public.invoices f
      on f.subscription_id = s.id
     and f.invoice_type = 'standard'
     and f.deleted_at is null
     and date_trunc('month', f.issue_date::timestamp) = date_trunc('month', now()::timestamp)
     -- Acelaşi vocabular ca în `_compune_factura_abonament`. Dacă cele două
     -- s-ar despărţi, un dealer ar apărea în listă şi ar crăpa la generare.
   where s.status in ('active', 'suspended')
     and not d.is_platform
   order by 2;
end;
$function$;
