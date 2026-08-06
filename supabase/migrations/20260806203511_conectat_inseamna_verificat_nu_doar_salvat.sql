-- „Conectat" trebuie să însemne „am întrebat ANAF şi a răspuns", nu „există un
-- şir în bază cu o dată în viitor".
--
-- CE SE VEDEA (6 aug 2026): ecranul de setări arăta o bandă verde, „Firma ta e
-- conectată", pe un dealer al cărui token e literal `FAKE…`. Apeşi „Verifică
-- legătura" şi primeşti roşu: „Token SPV invalid sau expirat". Două afirmaţii
-- contrare pe acelaşi ecran, în aceeaşi clipă.
--
-- Verdele se lua DOAR din `spv_token_expires_at > now()`. Adică din data scrisă
-- lângă token, nu din token. E ca şi cum ai spune că maşina merge fiindcă scrie
-- pe talon că are ITP valabil.
--
-- Coloanele de mai jos ţin minte RĂSPUNSUL, nu doar întrebarea. Butonul de
-- verificare le scrie; ecranul le citeşte. Când legătura pică, dealerul vede —
-- nu află la prima factură care nu pleacă.
--
-- 🟥 Fără valori ghicite pentru rândurile vechi: rămân NULL, adică
-- „neverificată niciodată", şi se arată aşa. Nu punem `true` ca să pară curat.

alter table public.dealership_settings
  add column if not exists anaf_verificat_la       timestamptz,
  add column if not exists anaf_verificare_ok      boolean,
  add column if not exists anaf_verificare_mesaj   text;

comment on column public.dealership_settings.anaf_verificat_la is
  'Când am întrebat ultima oară ANAF dacă legătura merge. NULL = niciodată.';
comment on column public.dealership_settings.anaf_verificare_ok is
  'Ce a răspuns ANAF atunci. NULL = neverificată; false = a refuzat.';
comment on column public.dealership_settings.anaf_verificare_mesaj is
  'Motivul refuzului, spus dealerului. NULL când a mers.';
