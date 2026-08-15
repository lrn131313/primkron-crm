-- Preţurile în lei, aduse la cursul BNR de azi (5,2435).
--
-- ## Ce se întâmplase
--
-- Preţul în lei se pune de mână, o dată, şi rămâne acolo — aşa a hotărât
-- ownerul pe 9 aug 2026: fără conversie automată, ca preţul să nu-i sară în
-- faţă clientului la fiecare mişcare a cursului.
--
-- Numai că un preţ pus de mână rămâne în urmă tăcut. Cel de 245 lei fusese pus
-- la cursul 5,00. Măsurat pe 14 aug 2026: derapaj de 4,64%, adică 19 lei/lună
-- pierduţi la fiecare client Gold.
--
-- ## Ce se pune
--
-- Curs verificat de owner la BNR: **1 € = 5,2435 lei**. Rotunjire la leu
-- întreg, decizie owner (14 aug 2026):
--
--   Silver    49 €  ->  257 lei   (49,01 €)
--   Gold      79 €  ->  414 lei   (78,95 €)
--   Platinum  99 €  ->  519 lei   (98,98 €)
--
-- În Stripe s-au făcut preţuri noi, iar cele vechi s-au ARHIVAT — clienţii
-- existenţi rămân pe preţul lor până sunt mutaţi cu anunţ. Aici se aduce
-- oglinda din bază la aceleaşi cifre, ca `verifica-cursul-abonamentelor.py`
-- să nu mai găsească două adevăruri.
--
-- ⚠️ `price_eur` RĂMÂNE. Nu e un preţ pe care-l încasăm — e reperul faţă de
-- care se măsoară derapajul. Vânzarea e doar în lei (owner, 14 aug 2026:
-- „operăm cu dealeri din România").

update public.subscription_plans set price_ron = 257.00 where code = 'basic';
update public.subscription_plans set price_ron = 414.00 where code = 'premium';
update public.subscription_plans set price_ron = 519.00 where code = 'enterprise';
