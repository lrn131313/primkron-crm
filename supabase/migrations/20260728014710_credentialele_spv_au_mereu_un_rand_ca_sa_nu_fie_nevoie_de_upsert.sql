-- `ON CONFLICT DO UPDATE` cere SELECT pe tabelă — exact dreptul pe care nu-l
-- dăm aplicaţiei. Măsurat: upsert-ul din client pică cu „permission denied for
-- table dealership_spv_credentials", în timp ce un UPDATE simplu trece.
--
-- Deci scoatem nevoia de upsert: fiecare dealership are un rând de la început,
-- iar aplicaţia doar îl modifică. Rândul gol nu înseamnă nimic — toate cele trei
-- coloane sunt NULL până când proprietarul salvează ceva.

insert into public.dealership_spv_credentials (dealership_id)
select d.id
from public.dealerships d
where not exists (
  select 1 from public.dealership_spv_credentials c where c.dealership_id = d.id
);

create or replace function public._creeaza_randul_de_credentiale_spv()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.dealership_spv_credentials (dealership_id)
  values (new.id)
  on conflict (dealership_id) do nothing;
  return new;
end;
$$;

comment on function public._creeaza_randul_de_credentiale_spv() is
  'Un dealership nou primeşte imediat rândul (gol) de credenţiale SPV, ca aplicaţia să nu aibă niciodată nevoie de INSERT — vezi migrarea care explică de ce upsert-ul nu e permis.';

drop trigger if exists trg_dealership_creeaza_credentiale_spv on public.dealerships;
create trigger trg_dealership_creeaza_credentiale_spv
  after insert on public.dealerships
  for each row execute function public._creeaza_randul_de_credentiale_spv();

-- Aplicaţia nu mai are nevoie să insereze: rândul există întotdeauna.
revoke insert on public.dealership_spv_credentials from authenticated;
