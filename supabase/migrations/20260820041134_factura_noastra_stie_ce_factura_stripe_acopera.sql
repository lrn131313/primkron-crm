-- Factura noastră nu ştia ce factură de la Stripe oglindeşte.
--
-- # Ce se vedea
--
-- Măsurat pe bază, azi:
--
--   coloane care leagă factura noastră de cea de la Stripe : 0
--
-- Există deja un lacăt care opreşte facturile duble — l-am probat, chiar sună:
--
--   uq_factura_abonament_pe_luna
--     unique (subscription_id, date_trunc('month', issue_date))
--     where subscription_id is not null and invoice_type='standard' and deleted_at is null
--
-- Dar el se uită la **luna NOASTRĂ de emitere**, nu la ce a plătit omul. Şi
-- exact asta se strică la cazul pentru care s-a făcut toată felia: plata
-- întârziată. Factura pe august, emisă pe 20 august cu scadenţă pe 25, e plătită
-- pe 26 — sau, dacă banca reîncearcă, pe 2 septembrie. Când vine semnalul, „care
-- factură a fost plătită?" nu se mai poate răspunde după lună: luna curentă e
-- deja alta, şi în ea stă factura pe septembrie.
--
-- # Ce se schimbă
--
-- Două coloane şi un lacăt:
--
--   · `stripe_invoice_id` — factura de la Stripe pe care o oglindeşte actul.
--     E numele propriu al plăţii: „banii ăştia sunt pentru hârtia asta", nu
--     „banii ăştia sunt de prin august".
--   · `stripe_hosted_invoice_url` — adresa paginii de plată a lui Stripe. Ăsta
--     E butonul „Plăteşte". Nu construim pagină de plată proprie: două programe
--     care încearcă să ia aceiaşi bani de pe acelaşi card înseamnă două
--     adevăruri despre cine a plătit.
--   · un index UNIC pe `stripe_invoice_id` — un semnal livrat de două ori (şi
--     Stripe chiar reîncearcă) nu are voie să taie două numere fiscale. Lacătul
--     stă în BAZĂ, nu în funcţie: o verificare făcută cu `select` înainte de
--     `insert` lasă două livrări simultane să treacă amândouă.
--
-- # De ce contează
--
-- Dealerul plăteşte factura restantă pe 2 septembrie. Fără cheia asta, plata s-ar
-- lipi de factura pe septembrie, iar cea pe august ar rămâne veşnic „neachitată"
-- — şi ar fi stornată automat, deşi omul dăduse banii.
--
-- Vezi `docs/superpowers/specs/2026-08-20-facturarea-abonamentelor-legata-de-stripe-design.md`.

alter table public.invoices
  add column stripe_invoice_id text,
  add column stripe_hosted_invoice_url text;

comment on column public.invoices.stripe_invoice_id is
  'Factura de la Stripe pe care o oglindeşte actul ăsta (`in_...`). Cheia după care se recunoaşte plata când vine, chiar dacă vine luna următoare.';

comment on column public.invoices.stripe_hosted_invoice_url is
  'Adresa paginii de plată a lui Stripe. Ăsta E butonul „Plăteşte" — nu construim pagină de plată proprie.';

create unique index uq_factura_pe_factura_stripe
    on public.invoices (stripe_invoice_id)
 where stripe_invoice_id is not null and deleted_at is null;
