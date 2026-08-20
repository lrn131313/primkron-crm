-- Când o factură de abonament nu se poate emite, rămâne o urmă în BAZĂ
-- ------------------------------------------------------------------
-- CE SE VEDEA: nimic. Exact asta e problema.
--
-- Stripe ne spune „omul a plătit". Noi încercăm să tăiem factura fiscală
-- românească. Dacă nu merge — n-avem serie fiscală, lipseşte ceva din antet,
-- regimul de TVA nu e ales — `factura_de_abonament_din_semnal_stripe` prinde
-- eroarea, o întoarce ca text şi merge mai departe. E corect că nu aruncă:
-- motivele sunt ALE NOASTRE, iar Stripe ar reîncerca degeaba trei zile.
--
-- Dar de acolo, singurul loc în care ajungea vestea era un `console.error` în
-- jurnalul site-ului. Adică: am încasat banii şi n-am dat factura, şi nu află
-- nimeni până când cineva se uită întâmplător în lista de facturi şi observă
-- un rând care lipseşte. O absenţă nu sare în ochi niciodată.
--
-- Comparaţie: e ca o casă de marcat care, când se blochează, nu sună şi nu
-- aprinde niciun bec — doar nu scoate bonul. Clientul pleacă, tu afli la
-- inventar.
--
-- CE SE SCHIMBĂ: eşecul se scrie într-o masă, cu motivul şi codul de eroare.
-- De acolo îl poate arăta ecranul de administrare (pasul următor), iar când
-- factura chiar se emite, rândul se închide singur.
--
-- Un singur rând pe factură Stripe: o reîncercare împrospătează motivul şi ora,
-- nu adaugă încă o linie. Altfel alarma ar deveni zgomot.

create table if not exists public.esecuri_facturare_abonament (
  id                uuid primary key default gen_random_uuid(),
  dealership_id     uuid not null references public.dealerships(id) on delete cascade,
  stripe_invoice_id text not null unique,
  motiv             text not null,
  cod               text,
  incercat_la       timestamptz not null default now(),
  incercari         integer not null default 1,
  rezolvat_la       timestamptz
);

comment on table public.esecuri_facturare_abonament is
  'Facturi de abonament pe care Stripe le-a confirmat plătite, dar pe care noi nu le-am putut emite. Se închid singure (rezolvat_la) când factura chiar iese.';
comment on column public.esecuri_facturare_abonament.motiv is
  'Textul erorii aşa cum l-a dat baza — se arată aşa cum e, nu se traduce într-un mesaj fix.';
comment on column public.esecuri_facturare_abonament.incercari is
  'De câte ori a venit acelaşi semnal Stripe fără să reuşim. Creşte, nu adaugă rânduri.';

-- Alarma se uită doar la ce n-a fost rezolvat; indexul o ţine ieftină.
create index if not exists idx_esecuri_facturare_nerezolvate
  on public.esecuri_facturare_abonament (incercat_la desc)
  where rezolvat_la is null;

-- Nimeni nu citeşte masa direct: se ajunge la ea doar prin RPC-uri de
-- administrare (SECURITY DEFINER). RLS pornit fără nicio poliţie = uşă zidită
-- pentru `authenticated`; `anon` e tăiat de santinela meselor noi.
alter table public.esecuri_facturare_abonament enable row level security;

-- Registrul păstrării refuză o masă neclasificată (`registrul_pastrarii_e_complet`).
insert into public.registrul_pastrarii
  (masa, regula, clasa, termen_luni, coloana_data, conditie, ce_tine, de_ce, adaugata_la, risc, nesigur)
values (
  'esecuri_facturare_abonament', 'implicita', 'urma', 24, 'incercat_la', null,
  'Câte o linie pentru fiecare factură de abonament pe care Stripe a confirmat-o plătită şi pe care noi n-am putut-o emite: firma, id-ul facturii de la Stripe, motivul exact dat de bază, codul de eroare, de câte ori s-a reîncercat şi când s-a rezolvat. Zero conţinut de afaceri al dealerului.',
  'E jurnalul NOSTRU despre ce n-a mers la noi, nu marfa lui — deci urmă. 24 de luni, aliniat cu `activity_log`: destul cât să poţi explica unui control de ce o lună n-a avut factură, fără să ţinem la nesfârşit. Are `dealership_id`, deci `_unde_e_firma` o recunoaşte şi moare odată cu firma, la ştergerea de 90 de zile.',
  now(), null, false
)
on conflict do nothing;
