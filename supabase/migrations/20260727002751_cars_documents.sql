-- Actele mașinii — ce documente predă vânzătorul odată cu autoturismul.
-- Oglindește exact forma lui `cars.features` (text[] nullable, fără default):
-- catalog bifabil + intrări scrise de mână, salvate ca ETICHETELE TIPĂRITE, în
-- ordinea în care apar pe document.
--
-- De ce etichetele și nu coduri: un contract semnat trebuie să-și păstreze
-- formularea. Dacă peste un an redenumim „Dovada inspecției tehnice periodice
-- (I.T.P.)", documentele deja emise nu au voie să se schimbe — iar chip-urile
-- se îngheață la generare tocmai ca textul să rămână cel de atunci.
--
-- Alimentează art. 3.3 din contractul cadru („Vânzătorul este obligat să remită
-- Cumpărătorului următoarele documente") și lista din Anexa 3 (PV predare-primire),
-- singurele două locuri unde apare lista. Până acum cadrul avea 6 rânduri
-- prepopulate identic pentru orice mașină, iar PV-ul 6 rânduri punctate goale.
alter table public.cars
  add column if not exists documents text[];

comment on column public.cars.documents is
  'Actele predate odată cu mașina (C.I.V., certificat de înmatriculare, ITP…), ca etichete tipărite, în ordinea de pe document. Sursa unică pentru cvc_cadru art. 3.3 și pvr.';
