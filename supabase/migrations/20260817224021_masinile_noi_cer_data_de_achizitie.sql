-- O mașină adăugată de acum înainte spune ȘI CÂND a intrat în curte
-- (`invoice_date` — data de pe factura de achiziție).
--
-- ## Ce se vedea
--
-- Măsurat pe 18 aug 2026: din 105 mașini, **21 n-aveau dată de achiziție**, iar
-- 8 dintre ele intraseră în ultimele 30 de zile. Pe ecran lipsa nu se vedea
-- deloc — mașina apărea normal în listă, doar că nu avea vechime.
--
-- Urmarea măsurată chiar ieri: cardul „Distribuție Vechime Stoc" arăta 18 din
-- 23 de mașini, fiindcă interogarea le scotea anume pe cele fără dată. Același
-- lucru se întâmplă în rapoarte: „zile în stoc", „mașini peste 90 de zile",
-- „viteza de rotație" — toate pornesc de la data asta. O mașină fără ea nu dă
-- eroare; pur și simplu nu e numărată nicăieri.
--
-- Comparație: e ca o mașină parcată fără bon de intrare. Nimeni nu te oprește
-- la poartă, dar la sfârșit de lună nu apare în niciun raport — și tu crezi că
-- ai raportul complet.
--
-- ## De ce e legată de `created_at` și nu e pur și simplu NOT NULL
--
-- Aceleași motive ca la prețuri (`20260804093506_masinile_noi_cer_ambele_preturi`):
-- cele 21 de fișe vechi trebuie să rămână EDITABILE. Un `NOT NULL` sau un CHECK
-- obișnuit s-ar aplica și la UPDATE, deci simpla schimbare a kilometrajului pe o
-- mașină veche ar fi picat cu o eroare despre factură. `created_at` nu se
-- schimbă niciodată pe un rând existent, deci pragul împarte curat:
-- vechi = scutit pe veci, nou = obligat.
--
-- Rândurile vechi rămân neatinse, dar se ARATĂ ca incomplete — cardul de
-- vechime are din 17 aug un rând gri, „Fără dată de achiziție".
--
-- ## De ce și în bază, nu doar în formular
--
-- Formularul cere data MEREU, și la editarea unei mașini vechi
-- (`car-form/schema.ts`). Garda de aici e pentru celelalte drumuri spre tabel —
-- importuri, scripturi de seed, RPC-uri — pe care un `zod` din browser nu le
-- vede. Exact așa au intrat cele 21: pe lângă formular.

ALTER TABLE public.cars DROP CONSTRAINT IF EXISTS cars_noi_au_data_achizitie;
ALTER TABLE public.cars
  ADD CONSTRAINT cars_noi_au_data_achizitie
  CHECK (
    created_at <= TIMESTAMPTZ '2026-08-18 00:00:00+00'
    OR invoice_date IS NOT NULL
  ) NOT VALID;

COMMENT ON CONSTRAINT cars_noi_au_data_achizitie ON public.cars IS
  'Mașinile adăugate după 18 aug 2026 au dată de achiziție (invoice_date). Cele 21 dinainte rămân scutite — pragul e pe created_at ca ele să poată fi editate mai departe.';
