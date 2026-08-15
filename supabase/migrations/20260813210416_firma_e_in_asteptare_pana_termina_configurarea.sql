-- O firmă nu e dealer până nu şi-a terminat configurarea.
--
-- ## Ce se vedea
--
-- Firma se năştea `status = 'active'` din secunda în care omul plătea — deşi
-- nu completase nimic: nici adresa, nici contul bancar, nici reprezentantul.
-- În panou arăta exact ca un dealer care lucrează de un an.
--
-- Owner, 14 aug 2026: „după ce plăteşte, să nu se creeze dealership cu date
-- goale sau placeholdere". Datele inventate au dispărut deja (vezi
-- `nu_mai_inventam_niciun_cod`); ce rămâne e ca firma să nu se DEA drept
-- terminată până nu e.
--
-- Comparaţie: ţi-ai luat firma la Registrul Comerţului, dar magazinul n-are
-- încă raft, casă de marcat şi program. Există, nu e deschis.
--
-- ## Ce se pune
--
-- Firma se naşte `pending` şi trece pe `active` SINGURĂ, în clipa în care
-- configurarea se bifează complet. Nimeni nu mai trebuie să-şi amintească s-o
-- mute — panoul are deja filtrul „În aşteptare", nefolosit până acum.
--
-- Nu e o poartă de acces: în aplicaţie dealerul e oprit oricum până termină
-- configurarea (`ProtectedRoute`). Asta e despre ce SPUNEM noi despre el.
--
-- ⚠️ Declanşatorul de aici a fost corectat imediat — vezi migrarea
-- `poarta_se_uita_la_valoare_nu_la_ce_scrie_in_comanda`.

alter table public.dealerships alter column status set default 'pending';

comment on column public.dealerships.status is
  'pending = plătit, dar configurarea nu e gata · active = configurarea terminată. Trece singur, vezi trg_firma_devine_activa.';

create or replace function public._firma_devine_activa()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if new.is_complete then
    update public.dealerships d
       set status = 'active'
     where d.id = new.dealership_id
       and d.status is distinct from 'active';
  end if;
  return null;
end;
$$;

comment on function public._firma_devine_activa() is
  'Ridică firma din „în aşteptare" în clipa în care configurarea se termină. Nu coboară niciodată înapoi: o configurare terminată rămâne terminată.';

drop trigger if exists trg_firma_devine_activa on public.onboarding_progress;
create trigger trg_firma_devine_activa
  after insert or update of is_complete on public.onboarding_progress
  for each row execute function public._firma_devine_activa();

-- Adevărul despre rândurile de acum.
update public.dealerships d
   set status = 'pending'
 where d.status = 'active'
   and exists (select 1 from public.onboarding_progress op
                where op.dealership_id = d.id and not op.is_complete);
