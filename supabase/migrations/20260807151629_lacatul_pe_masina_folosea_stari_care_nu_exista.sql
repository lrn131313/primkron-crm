-- Lacătul „o mașină, o vânzare activă" se uita după stări care nu mai există.
--
-- ## Ce se vede
--
-- Marchezi vânzarea „Pierdut". Mașina se eliberează în inventar, o vezi liberă.
-- Încerci să faci altă vânzare pe ea → refuzată. Mașina rămâne blocată pe viață.
--
-- ## Cauza
--
-- `20260316000000_create_sales_tables.sql:105` a creat indexul așa:
--
--     WHERE status NOT IN ('delivered', 'cancelled')
--
-- Stările s-au tradus în română mai târziu, iar `sales_status_check` permite azi
-- DOAR: prospect, calificat, oferta, negociere, castigat, contract_semnat,
-- pregatire_livrare, livrat, pierdut.
--
-- Niciun rând nu poate fi vreodată 'delivered' sau 'cancelled'. Deci excepția
-- nu se potrivea cu nimic, iar lacătul prindea TOATE vânzările — inclusiv pe
-- cele închise. Ca o ușă care se deschide la „cartelă verde", după ce toate
-- cartelele au fost redenumite: nu se mai deschide pentru nimeni.
--
-- 🟥 Lecția: o listă de valori scrisă de mână într-un `WHERE` nu e verificată de
-- nimic — nici de `tsc`, nici de Postgres. Redenumirea stărilor a trecut pe
-- lângă ea în tăcere. Același tipar ca la [[feedback-hand-written-field-lists-drift]].
--
-- ## Ce se repară, pe lângă nume
--
-- Se adaugă și `deleted_at IS NULL`. O vânzare ștearsă logic blocheaza mașina
-- la fel de tare ca una vie — ceea ce e greșit din același motiv: nu e activă.
-- Restul codului folosește deja predicatul ăsta (vezi
-- `fn_contractul_semnat_isi_face_vanzarea`), doar indexul rămăsese pe dinafară.
--
-- Numele indexului rămâne NESCHIMBAT, fiindcă `translateDbError.ts:19` traduce
-- eroarea după el. Mesajul de acolo — „Anulează sau finalizează vânzarea
-- existentă" — devine adevărat abia acum: până azi, nici anularea, nici
-- finalizarea nu deblocau nimic.
--
-- ## Verificat înainte de aplicare
--
-- 0 mașini au două vânzări sub predicatul nou, deci indexul se pune fără
-- curățenie de date.
--
-- ## Control negativ (4/4, în tranzacții anulate)
--
--   A) a doua peste vânzare ACTIVĂ   -> BLOCATĂ  (corect)
--   B) a doua după PIERDUT           -> PERMISĂ  (corect)  ← defectul reparat
--   C) a treia după ȘTERGERE logică  -> PERMISĂ  (corect)
--   D) vânzare nouă pe mașină LIVRATĂ-> PERMISĂ  (corect, revânzare)
--
-- ⚠️ Trecerile de stare NU se pot face cu `UPDATE ... SET status`:
-- `_sales_block_direct_status_update()` le refuză. Proba B a folosit
-- `change_sale_status(id, 'pierdut', 'pret', …)`, calea reală.

DROP INDEX IF EXISTS public.idx_sales_unique_active_car;

CREATE UNIQUE INDEX idx_sales_unique_active_car
  ON public.sales (car_id)
  WHERE car_id IS NOT NULL
    AND deleted_at IS NULL
    AND status NOT IN ('livrat', 'pierdut');

COMMENT ON INDEX public.idx_sales_unique_active_car IS
  'O mașină are cel mult o vânzare ACTIVĂ. „Activă" = nu e livrată, nu e pierdută, nu e ștearsă logic. Până la 7 aug 2026 excepția era scrisă cu stările vechi în engleză (delivered/cancelled), care nu mai există — deci lacătul bloca și vânzările închise, iar o mașină cu vânzare pierdută nu mai putea fi vândută niciodată.';
