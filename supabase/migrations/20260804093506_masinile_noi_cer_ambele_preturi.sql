-- O mașină adăugată de acum înainte are AMÂNDOUĂ prețurile: cât a costat
-- (`price_ron`, lei) și cu cât se vinde (`list_price`, euro).
--
-- Măsurat pe 101 mașini: 16 fără preț de vânzare, 29 fără preț de achiziție.
-- Pe ecran, lipsa arăta „—" — exact ca un preț de zero. O mașină fără preț de
-- vânzare nu poate intra în niciun calcul de câștig, deci dispărea tăcut din
-- rapoarte. Un raport din care lipsește un sfert din inventar arată exact ca
-- unul complet.
--
-- ## De ce e legată de `created_at` și nu e pur și simplu NOT NULL
--
-- Cele 45 de fișe incomplete au fost umplute haotic, înainte, și trebuie să
-- rămână editabile: un `NOT VALID` obișnuit se aplică și la UPDATE, deci
-- schimbarea kilometrajului unei mașini vechi ar fi eșuat cu o eroare despre
-- preț. `created_at` nu se schimbă niciodată pe un rând existent, deci pragul
-- împarte curat: vechi = scutit pe veci, nou = obligat.
--
-- Comparație: e ca regula „de la 1 septembrie, toate mașinile noi din parc au
-- trusă medicală". Nu golești parcul; ceri de la mașinile care intră.
--
-- Formularul cere prețul MEREU, și la editarea unei mașini vechi (`car-form/
-- schema.ts`). Garda de aici e pentru celelalte drumuri spre tabel — importuri,
-- scripturi, RPC-uri — pe care un `zod` din browser nu le vede.

ALTER TABLE public.cars DROP CONSTRAINT IF EXISTS cars_noi_au_pret_vanzare;
ALTER TABLE public.cars
  ADD CONSTRAINT cars_noi_au_pret_vanzare
  CHECK (
    created_at <= TIMESTAMPTZ '2026-08-04 00:00:00+00'
    OR (list_price IS NOT NULL AND list_price > 0)
  ) NOT VALID;

ALTER TABLE public.cars DROP CONSTRAINT IF EXISTS cars_noi_au_pret_achizitie;
ALTER TABLE public.cars
  ADD CONSTRAINT cars_noi_au_pret_achizitie
  CHECK (
    created_at <= TIMESTAMPTZ '2026-08-04 00:00:00+00'
    OR (price_ron IS NOT NULL AND price_ron > 0)
  ) NOT VALID;

COMMENT ON CONSTRAINT cars_noi_au_pret_vanzare ON public.cars IS
  'Mașinile adăugate după 4 aug 2026 au preț de vânzare (euro). Cele 16 dinainte rămân scutite — pragul e pe created_at ca ele să poată fi editate mai departe.';
COMMENT ON CONSTRAINT cars_noi_au_pret_achizitie ON public.cars IS
  'Mașinile adăugate după 4 aug 2026 au preț de achiziție (lei). Cele 29 dinainte rămân scutite.';
