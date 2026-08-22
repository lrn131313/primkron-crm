-- Un singur rând de jurnal scris la plural.
--
-- ## Ce se vedea
--
-- Proba nouă `scripts/verifica-cuvintele-jurnalului.py`, prima rulare
-- (22 aug 2026), a găsit pe fișa mașinii un rând scris `entity_type = 'sales'`.
-- Ecranele știu să deseneze `'sale'` (singular) — cuvântul pe care-l scrie codul
-- de azi, în 116 rânduri. Cel la plural iese fără iconiță și fără link, sub
-- eticheta „Altele".
--
-- Un singur rând, din 13 mai 2026: „Vânzare ștearsă (pregatire_livrare)".
-- Nimic din cod nu mai scrie așa — măsurat: 0 potriviri pentru
-- `entityType: 'sales'`.
--
-- ## De ce contează un singur rând
--
-- Fiindcă e aceeași clasă cu cele 65 de rânduri de acord de test drive reparate
-- cu o oră mai devreme: cine scrie și cine citește folosesc cuvinte diferite,
-- iar rândul dispare fără să se plângă nimeni. Diferența e doar de mărime.
-- Lăsat acolo, ar ține paza roșie pentru totdeauna — iar o pază mereu roșie e
-- una pe care nimeni n-o mai citește.
--
-- `entity_id` arată către o vânzare ștearsă, ceea ce e normal pentru un rând
-- `sale_deleted`: fapta rămâne scrisă după ce lucrul a plecat.

do $$
declare v_mutate int;
begin
  update public.activity_log set entity_type = 'sale' where entity_type = 'sales';
  get diagnostics v_mutate = row_count;

  if exists (select 1 from public.activity_log where entity_type = 'sales') then
    raise exception 'Au rămas rânduri cu „sales".';
  end if;

  raise notice 'Mutate din „sales" în „sale": %.', v_mutate;
end $$;
