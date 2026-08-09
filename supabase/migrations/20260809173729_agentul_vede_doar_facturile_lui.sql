-- Agentul vede doar facturile lui — nu şi pe ale colegului.
--
-- Decizie owner, 9 aug 2026: „fiecare agent îşi va vedea doar propriile
-- lucruri (+ cele atribuite de owner), nu şi pe cele ale colegului, valabil pe
-- toate modulele. Şi la facturi la fel."
--
-- ## De ce nu e destul `created_by`
--
-- Factura o emite adesea altcineva decât agentul care a făcut vânzarea —
-- patronul sau contabilul apasă butonul. Dacă m-aş lua după cine a apăsat,
-- agentul n-ar vedea factura propriei vânzări.
--
-- Măsurat: 20 din 21 de facturi sunt legate de o vânzare, şi toate 20 au agent
-- prin ea. Deci legătura bună e prin vânzare, nu prin cine a tipărit.
--
-- ## Portiţa
--
-- `can_manage_users` = patron sau administrator. Ei văd tot, ca până acum.
--
-- Tiparul e copiat din `sales_select`, care face deja exact asta din 7 aug —
-- ca să nu existe două feluri de a răspunde la aceeaşi întrebare.
--
-- ## Probat (rulat şi anulat, 9 aug 2026)
--
--   dealership cu 21 de facturi, 1 patron, 1 agent
--   · agentul, fără nicio vânzare a lui ....... vede 0
--   · patronul ................................ vede 21
--   · CONTROL POZITIV: îi dau agentului 1
--     vânzare cu factură ...................... vede exact 1, chiar aceea
--
-- Controlul pozitiv contează: „vede 0" singur ar fi arătat la fel şi dacă
-- politica bloca tot.

-- Ajutătoarea trece peste RLS-ul lui `sales` înadins: o interogare obişnuită pe
-- `sales` dinăuntrul unei politici ar fi filtrată la rândul ei şi ar ascunde
-- tocmai rândul după care întreb.
create or replace function public.agentul_vanzarii(p_sale_id uuid)
returns uuid
language sql
stable
security definer
set search_path to 'public', 'pg_temp'
as $$
  select s.agent_id from public.sales s where s.id = p_sale_id
$$;

comment on function public.agentul_vanzarii(uuid) is
  'Agentul unei vânzări, citit peste RLS. Folosit de politica de citire a facturilor.';

drop policy if exists invoices_select on public.invoices;

create policy invoices_select on public.invoices
for select
using (
  (
    (
      dealership_id in (
        select p.dealership_id from public.profiles p where p.id = (select auth.uid())
      )
      and (select d.is_active from public.dealerships d where d.id = invoices.dealership_id)
      and (
        -- a mea prin vânzare…
        public.agentul_vanzarii(invoices.sale_id) = (select auth.uid())
        -- …sau am emis-o eu…
        or invoices.created_by = (select auth.uid())
        -- …sau sunt patron/administrator şi le văd pe toate.
        or public.can_manage_users((select auth.uid()))
      )
    )
    or public.is_saas_admin((select auth.uid()))
  )
  and (select public.dealership_has_feature(invoices.dealership_id, 'module.invoices'))
);
