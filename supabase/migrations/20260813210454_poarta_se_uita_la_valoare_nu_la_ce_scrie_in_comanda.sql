-- 🟥 `after update OF is_complete` nu se aprindea niciodată.
--
-- Postgres aprinde `UPDATE OF coloana` doar când coloana aia e SCRISĂ ÎN
-- COMANDĂ. Iar `is_complete` nu se scrie de nimeni din afară: îl calculează un
-- alt declanşator, `update_onboarding_progress`, care rulează ÎNAINTE, din
-- bifele de paşi. Comanda spune „pune step_first_car = true"; `is_complete`
-- devine true pe drum, dar numele lui nu apare nicăieri în comandă — deci
-- pentru poarta noastră nu s-a atins nimic.
--
-- Comparaţie: paznicul are ordin „ridică bariera când cineva zice «gata»".
-- Nimeni nu zice «gata» — se aprinde doar beculeţul verde. Paznicul aşteaptă
-- la nesfârşit un cuvânt care nu vine.
--
-- Reparaţia: se uită la VALOARE, nu la ce scrie în comandă.
--
-- Prins de controlul negativ: firma rămânea `pending` şi după ce configurarea
-- se bifa complet.
--
-- ## Probat, în tranzacţie dată înapoi
--
--   ✅ la naştere            -> pending
--   ✅ configurare terminată -> active (a trecut singură)
--   ✅ pas debifat după aia  -> rămâne active (nu coboară niciodată)

drop trigger if exists trg_firma_devine_activa on public.onboarding_progress;
create trigger trg_firma_devine_activa
  after insert or update on public.onboarding_progress
  for each row
  when (new.is_complete)
  execute function public._firma_devine_activa();
