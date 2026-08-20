-- Factura n-avea niciun loc în care să scrie că a fost plătită.
--
-- # Ce se vedea
--
-- Pe fiecare factură de abonament tipărită scria, negru pe alb:
--
--     Data emiterii: 20.08.2026 · Scadenţa: achitată
--
-- Cuvântul „achitată" e scris FIX în şablon
-- (`SablonFacturaAbonament.tsx`, rândul 129) — nu vine din nicio dată. Adică
-- hârtia spune „plătit" şi când n-a plătit nimeni. E ca un chitanţier pe care
-- scrie „ACHITAT" din tipografie: nu-l poţi crede niciodată, fiindcă spune la
-- fel indiferent ce s-a întâmplat.
--
-- Măsurat pe bază, azi:
--
--   coloane despre plată în `public.invoices` : 0   (din 52 de coloane)
--   facturi vii                               : 23
--   facturi cu scadenţă completată            : 0   (toate 23 au `due_date` NULL)
--
-- Deci nu era o scăpare de afişare: nicăieri în bază nu exista locul în care
-- să se scrie răspunsul. Şablonul nu MINŢEA, n-avea ce citi.
--
-- # Ce se schimbă
--
-- O coloană: `paid_at` — clipa în care banii au intrat, aşa cum o spune Stripe.
-- NULL = neplătită. Atât.
--
-- Plus un index pe „neplătite, după scadenţă" — întrebarea pe care o va pune
-- zilnic măturătorul care stornează facturile rămase neachitate.
--
-- # Ce NU se pune, anume
--
-- Nicio constrângere de felul „`paid_at` nu poate fi înainte de `issue_date`".
-- Pare curată, dar interzice un caz REAL: Stripe încasează la 23:58 UTC, iar
-- vestitorul nostru emite factura la 00:02, deci a doua zi. Plata ar fi „înainte
-- de emitere" şi rândul ar fi respins. O regulă care refuză realitatea nu e o
-- regulă, e un bug care aşteaptă.
--
-- # De ce contează
--
-- De aici încolo se poate răspunde la singura întrebare care contează pentru
-- dealer când deschide factura: **mai am ceva de plătit sau nu?** Fără coloana
-- asta, butonul „Plăteşte", scadenţa adevărată şi stornarea automată n-au pe ce
-- se sprijini — toate trei întreabă acelaşi lucru.
--
-- Vezi `docs/superpowers/specs/2026-08-20-facturarea-abonamentelor-legata-de-stripe-design.md`.

alter table public.invoices
  add column paid_at timestamptz;

comment on column public.invoices.paid_at is
  'Clipa în care factura a fost plătită, aşa cum o spune Stripe. NULL = neplătită. Nu se ghiceşte din alte câmpuri: „achitată" pe hârtie se citeşte DOAR de aici.';

-- Întrebarea măturătorului zilnic: „ce e neplătit şi i-a trecut scadenţa?"
create index invoices_neplatite_dupa_scadenta
    on public.invoices (due_date)
 where paid_at is null and deleted_at is null;
