-- Data vânzării şi cumpărătorul stau LIPITE de statusul maşinii.
--
-- ## Ce se vedea
--
-- O maşină pusă înapoi pe „Disponibil" rămânea cu data vânzării şi cu
-- cumpărătorul de la vânzarea anulată. În listă scria „Disponibil", în fişă
-- scria „vândută pe 17 martie". E ca şi cum ai şterge numele de pe rezervarea
-- de la restaurant, dar ai lăsa masa ocupată.
--
-- Măsurat azi, 16 aug 2026, în baza de producţie:
--
--   Hyundai Tucson N Line   STK-2025-007         Disponibil  + dată de vânzare
--   Skoda Octavia           QA-CAR-DIESEL-FULL   Disponibil  + dată de vânzare
--   Lexus UX250h            LU2017531            Disponibil  + cumpărător
--   Skoda Octavia RS iV     STK-2025-006         Conformizare + dată de vânzare
--
-- ## De ce se întâmpla
--
-- Regula „la eliberare se şterg data şi cumpărătorul" era scrisă DE MÂNĂ în
-- fiecare drum: în cascada de vânzări (`fn_sync_car_status_on_sale`), în
-- cascada de contracte (`revert_sold_car_cascade`), în anularea contractului.
-- Şase locuri, toate corecte. Al şaptelea drum — schimbarea simplă de status
-- din lista Stoc sau de pe fişa maşinii — n-o avea. Nimeni nu i-a spus.
--
-- Declanşatorul vechi (`set_car_sold_timestamp`) ştia doar să PUNĂ data când
-- maşina intra în „Vândut". Să o ia înapoi nu ştia. Un întrerupător care
-- aprinde lumina, dar n-o stinge.
--
-- ## Ce se face acum
--
-- Regula se mută dintr-o listă de şase locuri într-un singur paznic, lângă
-- coloană. El nu întreabă „de unde vii", ci se uită la ce eşti ACUM:
--
--   * data vânzării există DOAR cât timp statusul e „Vândut";
--   * un om lipit de maşină (cumpărător sau cine a rezervat-o) are voie doar
--     pe „Vândut", „Vânzare în curs" şi „Rezervat".
--
-- Rezervarea fără client rămâne perfect validă — regula ownerului, 16 aug
-- 2026: „poţi rezerva maşina general sau poţi rezerva per client, este ok".
--
-- ## Ce NU face
--
-- Nu umblă la rândurile vechi. Nu ghiceşte nicio dată de vânzare pentru cele
-- două maşini „Vândut" care n-au una — nu ştim când s-au vândut, şi n-o
-- inventăm. Rândurile stricate se îndreaptă singure în clipa în care cineva le
-- atinge, fiindcă paznicul stă pe fiecare scriere.
--
-- Probă: `scripts/proba-vanzarea-sta-lipita-de-status.sql` (5 probe; înainte
-- de migrarea asta pică 1 şi 2).

create or replace function public.vanzarea_sta_lipita_de_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- 1. Data vânzării trăieşte doar cât ţine „Vândut".
  if new.status is distinct from 'sold' then
    new.sold_at := null;
  elsif tg_op = 'UPDATE' and old.status is distinct from 'sold' then
    -- Abia acum devine vândută → i se pune ceasul.
    new.sold_at := now();
  end if;
  -- Rândul nou născut direct „Vândut" (import, mutare de date) îşi păstrează
  -- data primită. Dacă n-a primit niciuna, rămâne fără — o maşină vândută
  -- fără dată e o lipsă cinstită, nu una de acoperit cu ora de acum.

  -- 2. Un om stă lipit de maşină doar unde are ce căuta.
  if coalesce(new.status, '') not in ('sold', 'sold_pending', 'reserved') then
    new.sold_to := null;
  end if;

  return new;
end;
$$;

comment on function public.vanzarea_sta_lipita_de_status() is
  'Ţine cars.sold_at şi cars.sold_to în acord cu cars.status, la FIECARE scriere. Data vânzării doar pe „sold"; cumpărătorul/cine a rezervat doar pe „sold", „sold_pending", „reserved". Înlocuieşte set_car_sold_timestamp, care ştia doar să pună data, nu şi să o ia înapoi.';

drop trigger if exists trigger_set_car_sold_timestamp on public.cars;
drop function if exists public.set_car_sold_timestamp();

-- Fără `OF status`: paznicul trebuie să prindă şi scrierile care ating doar
-- `sold_to` sau doar `sold_at`, nu doar pe cele care schimbă statusul.
create trigger trg_vanzarea_sta_lipita_de_status
  before insert or update on public.cars
  for each row execute function public.vanzarea_sta_lipita_de_status();
