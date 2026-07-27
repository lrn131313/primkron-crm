-- ── `remaining_amount` nu mai rămâne în urma prețului ───────────────────────
--
-- `remaining_amount` e o valoare DERIVATĂ: `sale_price − discount − total_paid`.
-- Nimic din aplicație n-o scrie (verificat: toate cele ~20 de apariții din
-- `src/` sunt citiri) — o întrețin doar două funcții din bază:
--
--   · `fn_init_sale_remaining`   — la INSERT, dacă e NULL
--   · `fn_rollup_sale_payments`  — când se mișcă o plată
--
-- Lipsea al treilea caz: **modificarea prețului**. `UPDATE sales SET sale_price
-- = …` nu recalcula nimic, iar sincronizarea documentului chiar scrie coloana
-- (`contract_sync_writes_price_column`). Rezultatul: 9 din 21 de vânzări aveau
-- `remaining_amount ≠ sale_price − discount − total_paid`.
--
-- Dovezi din bază:
--   · o vânzare fără NICIO plată: preț 17.250, `remaining_amount` 18.500
--     (prețul a scăzut, restul a rămas cel vechi)
--   · o vânzare cu plăți reale: 60.000 − 54.321 = 5.679, stocat 679
--
-- ## De ce contează dincolo de un KPI greșit
--
-- `remaining_amount > 0` e o POARTĂ, nu doar o cifră afișată: în
-- `useSaleStatusFlow` decide dacă livrarea cere confirmarea de finanțare
-- asigurată. Pe vânzarea complet plătită (45.000 preț, 45.000 încasat) valoarea
-- stocată era tot 45.000, deci livrarea ar fi cerut confirmare pentru 45.000 €
-- „rest de plată" pe o vânzare fără niciun rest. În sens invers, o vânzare
-- neplătită al cărei preț a crescut poate trece pe lângă poartă.
--
-- Alimentează în plus dashboard-ul („de încasat"), rapoartele, lista de
-- vânzări, fila de vânzări a mașinii și KPI-urile clientului.
--
-- ## Alternativa mai tare, nealeasă intenționat
--
-- `remaining_amount` ar putea fi `GENERATED ALWAYS AS (…) STORED`, ceea ce ar
-- face invariantul imposibil de încălcat. Ar cere însă DROP + ADD pe o coloană
-- a unei tabele centrale și rescrierea celor două funcții care o scriu explicit
-- (o coloană generată respinge scrierea directă). E o schimbare de schemă cu
-- rupere, deci rămâne o decizie pentru proprietarul proiectului, nu una luată
-- în treacăt. Trigger-ul de mai jos dă acelaşi invariant, reversibil.

create or replace function public._sales_recalc_remaining()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $$
BEGIN
  -- Aceeași formulă ca în `fn_rollup_sale_payments`. Dacă una se schimbă,
  -- trebuie schimbate amândouă — de aceea e scrisă identic, nu „echivalent".
  NEW.remaining_amount :=
    NEW.sale_price - COALESCE(NEW.discount_amount, 0) - COALESCE(NEW.total_paid, 0);
  RETURN NEW;
END;
$$;

-- `WHEN` în declarația trigger-ului, nu un `IF` în corp: pe UPDATE-urile care
-- nu ating niciunul dintre cele trei câmpuri, funcția nici măcar nu se apelează.
drop trigger if exists trg_sales_recalc_remaining on public.sales;
create trigger trg_sales_recalc_remaining
  before update on public.sales
  for each row
  when (
    NEW.sale_price      IS DISTINCT FROM OLD.sale_price
    OR NEW.discount_amount IS DISTINCT FROM OLD.discount_amount
    OR NEW.total_paid      IS DISTINCT FROM OLD.total_paid
  )
  execute function public._sales_recalc_remaining();

revoke all on function public._sales_recalc_remaining() from public, anon, authenticated;

-- Rândurile deja stricate. Nu e o „migrare de date" opțională: câtă vreme
-- rămân aşa, poarta de livrare decide pe cifre false.
update public.sales
   set remaining_amount = sale_price - COALESCE(discount_amount, 0) - COALESCE(total_paid, 0)
 where deleted_at IS NULL
   and abs(
         remaining_amount
         - (sale_price - COALESCE(discount_amount, 0) - COALESCE(total_paid, 0))
       ) > 0.01;
