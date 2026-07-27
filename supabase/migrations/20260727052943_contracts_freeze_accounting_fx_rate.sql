-- Marja unei vânzări vechi se calcula cu cursul de AZI, fiindcă nu exista
-- niciun curs păstrat de la semnare. Rezultatul: aceeași vânzare raporta altă
-- marjă de la o zi la alta, fără ca ceva să se fi schimbat în realitate.
--
-- `lei_rate_used` NU e potrivit pentru asta, deși pare. Acela e cursul
-- COMERCIAL tipărit pe contract: `lei_rate_mode` poate fi 'bnr_plus1' (BNR plus
-- 1%) sau 'manual' (negociat cu clientul). Folosindu-l la marjă, adaosul
-- comercial ar intra în contabilitate. În plus se scrie doar pentru
-- `cvc_national` — măsurat: 0 din 38 de astfel de contracte au ajuns vreodată
-- „generat", deci linia aceea de cod n-a rulat niciodată, iar `cvc_cadru`
-- (contractul din care se calculează marjele) n-o atinge deloc.
--
-- Coloana de față e cursul de REFERINȚĂ (BNR) de la data generării, folosit
-- exclusiv la raportare. Cele două pot să difere, și e corect să difere.
alter table public.contracts
  add column if not exists fx_rate_at_signing numeric;

comment on column public.contracts.fx_rate_at_signing is
  'Curs BNR (lei/euro) îngheţat la generarea documentului, pentru RAPORTARE. Marja unei vânzări se calculează la cursul de atunci, nu la cel de azi. DIFERIT de lei_rate_used, care e cursul comercial tipărit pe contract (poate fi BNR+1% sau negociat).';

-- Imutabilă după ce a fost scrisă, ca `cost_at_signing`: o bază de raportare
-- care se poate rescrie nu e o bază.
create or replace function public.prevent_fx_rate_overwrite()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $$
begin
  if OLD.fx_rate_at_signing is not null
     and NEW.fx_rate_at_signing is distinct from OLD.fx_rate_at_signing then
    raise exception 'fx_rate_at_signing nu se mai poate schimba după ce a fost înregistrat (document: %)', OLD.id;
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_prevent_fx_rate_overwrite on public.contracts;
create trigger trg_prevent_fx_rate_overwrite
  before update on public.contracts
  for each row execute function public.prevent_fx_rate_overwrite();
