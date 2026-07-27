-- Un document nu poate pleca la client contrazicându-se singur.
--
-- Oferta OFR-2026-000010, deja generată, tipărește clientului:
--     Preț Listă Autoturism: 31.000 EUR
--     Reducere comercială:    5.000 EUR
--     VALOARE PLATĂ:         35.000 EUR
-- 31.000 − 5.000 = 26.000. Prețul „redus" e mai mare decât cel de listă.
--
-- Cauza e structurală, nu o greșeală de tastare: `sale_price` vine din vânzare,
-- iar `list_price_at_signing` din mașină — două surse independente, pe care
-- nimic nu le reconcilia în momentul în care documentul se îngheață. Măsurat:
-- 150 din 155 de ciorne și 7 din 10 documente generate sunt incoerente.
--
-- Formularul CALCULEAZĂ deja corect (`listă − reducere = final`, DateTab) și
-- reconciliază la deschidere (`reconcilePriceTriple`), deci o ciornă deschisă se
-- repară singură. Garda de față acoperă gaura rămasă: generarea unui document
-- care n-a trecut niciodată prin formular. Se aplică doar la ieșirea din ciornă.
-- Ciornele rămân libere — acolo se lucrează.
--
-- Documentele deja generate NU se ating: sunt istoric. Se blochează doar
-- producerea altora.

create or replace function public._contracts_preturi_coerente()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $$
DECLARE
  v_asteptat numeric;
BEGIN
  -- Doar la ieșirea din ciornă. Un document deja ne-ciornă care se mută mai
  -- departe (generated → trimis) nu se re-verifică: cifrele lui sunt îngheţate.
  IF NOT (TG_OP = 'UPDATE' AND OLD.status = 'draft' AND NEW.status <> 'draft') THEN
    RETURN NEW;
  END IF;

  -- Fără preț de listă nu există relația de verificat (unele tipuri de document
  -- tipăresc doar prețul final).
  IF NEW.list_price_at_signing IS NULL OR NEW.sale_price IS NULL THEN
    RETURN NEW;
  END IF;

  v_asteptat := NEW.list_price_at_signing - COALESCE(NEW.discount, 0);

  IF abs(NEW.sale_price - v_asteptat) > 0.01 THEN
    RAISE EXCEPTION
      'Prețurile documentului nu se leagă: listă % − reducere % = %, dar prețul final e %. Deschide documentul și corectează-le înainte de generare.',
      NEW.list_price_at_signing, COALESCE(NEW.discount, 0), v_asteptat, NEW.sale_price
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

drop trigger if exists trg_contracts_preturi_coerente on public.contracts;
create trigger trg_contracts_preturi_coerente
  before update on public.contracts
  for each row execute function public._contracts_preturi_coerente();

revoke all on function public._contracts_preturi_coerente() from public, anon, authenticated;
