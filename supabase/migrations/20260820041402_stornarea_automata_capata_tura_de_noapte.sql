-- Un paznic angajat fără tură nu păzeşte nimic.
--
-- Măturătorul din migrarea precedentă exista, dar nu-l chema nimeni. Vezi
-- [[feedback_paznic_angajat_fara_tura]] — clasa de defect în care o verificare
-- perfect scrisă stă degeaba fiindcă n-are declanşator.
--
-- Ora contează: **00:05, ÎNAINTE de reconcilierea de la 00:10.** Măturătorul
-- trece abonamentul pe `expired`; reconcilierea, care rulează după, vede starea
-- nouă şi stinge firma în ACEEAŞI noapte. Invers, dealerul ar rămâne o zi
-- întreagă cu firma marcată activă după ce accesul i s-a tăiat.

select cron.schedule(
  'stornarea-facturilor-neplatite',
  '5 0 * * *',
  $$select public.stornarea_facturilor_neplatite()$$
);
