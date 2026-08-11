-- O vânzare are întotdeauna o mașină.
--
-- Owner, 11 aug 2026: „vânzările sunt doar de mașini, fără serviciu."
--
-- ── Ce se vedea ─────────────────────────────────────────────────────────────
--
-- O vânzare fără mașină nu se putea crea deloc, dar mesajul nu spunea asta:
--
--   null value in column "regim_marja" of relation "invoices"
--   violates not-null constraint
--
-- Adică: aplicația se apuca să facă proforma vânzării, se ducea să întrebe
-- mașina în ce regim de TVA e, nu găsea nicio mașină, și cădea acolo. Vina era
-- la trei paşi distanţă de cauză.
--
-- Comparaţie: ceri o pizza fără să spui ce fel, iar bucătarul îţi răspunde „nu
-- găsesc cuptorul". Adevărul e „n-ai zis ce pizza".
--
-- ── Ce se schimbă ───────────────────────────────────────────────────────────
--
-- Regula pe care a spus-o owner-ul se scrie ACUM în bază, unde era doar
-- presupusă. Rândul e refuzat înainte să pornească declanşatorul care face
-- documentele (`auto_generate_deal_drafts` e AFTER INSERT, constrângerile se
-- verifică înaintea lui) — deci omul citeşte cauza, nu simptomul.
--
-- Şi contează dincolo de mesaj: `sales.car_id` era declarat ca putând lipsi, aşa
-- că fiecare cod care citeşte o vânzare trebuia să se apere de un caz care nu
-- există. Acum se ştie.
--
-- ── Ce NU se atinge ─────────────────────────────────────────────────────────
--
-- O singură vânzare din 21 n-are mașină, din 15 martie 2026. Rămâne. `NOT VALID`
-- înseamnă că Postgres nu se uită la rândurile vechi, doar la cele noi şi la
-- modificări. Fără migrări care ghicesc ce mașină ar fi fost.
--
-- ── Probat în tranzacţie anulată (11 aug 2026) ──────────────────────────────
--
--   NEGATIV: fără mașină → oprit, „violates check constraint sales_cere_masina"
--            (cauza, nu simptomul `regim_marja` de dinainte)
--   POZITIV: cu mașină → a intrat

alter table public.sales
  add constraint sales_cere_masina
  check (car_id is not null)
  not valid;

comment on constraint sales_cere_masina on public.sales is
  'Owner, 11 aug 2026: vânzările sunt doar de mașini, fără serviciu. NOT VALID: vânzarea fără mașină din 15 martie rămâne neatinsă.';
