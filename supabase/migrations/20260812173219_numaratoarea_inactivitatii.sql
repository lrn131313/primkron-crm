-- Numărătoarea celor 90 de zile fără abonament
-- ============================================================================
--
-- Pasul 1 din `docs/superpowers/specs/2026-08-12-stergerea-datelor-90-zile-design.md`.
-- Nedistructiv: doar ţine socoteala. Ştergerea vine mult mai târziu, cu comutator
-- separat.
--
-- ## De ce nu se poate deduce din starea abonamentului
--
-- Un dealer care a stat 60 de zile fără plată, a plătit o lună şi s-a oprit iar arată
-- ASTĂZI exact ca unul oprit ieri: rândul din bază scrie „expirat", fără să spună de
-- când. Regula ownerului („90 de zile LA RÂND") n-are cum să fie verificată fără o dată
-- scrisă explicit, care se şterge la fiecare plată.
--
-- ## Cele două mecanisme, şi de ce sunt asimetrice DINADINS
--
--   plăteşte  → data se ŞTERGE pe loc, în aceeaşi tranzacţie cu plata (declanşator)
--   expiră    → data se PUNE de treaba de noapte, cu momentul real al expirării
--
-- Asimetria e regula de siguranţă: **o treabă de noapte ratată nu poate provoca o
-- ştergere, doar o poate amâna.** Ştergerea numărătorii nu are voie să aştepte pe nimeni;
-- punerea ei poate aştepta oricât. Greşelile cad întotdeauna de partea în care nu se
-- pierde nimic.

-- ── 1. Data ────────────────────────────────────────────────────────────────
alter table public.dealerships
  add column if not exists inactiv_din timestamptz;

comment on column public.dealerships.inactiv_din is
  'Momentul din care firma nu mai are acces în CRM. NULL = are acces. Se şterge la orice plată. După 90 de zile neîntrerupte, datele se şterg — vezi specificaţia din 12 aug 2026.';

-- Căutarea zilnică merge doar pe cele care chiar numără.
create index if not exists idx_dealerships_inactiv_din
  on public.dealerships (inactiv_din)
  where inactiv_din is not null;

-- ── 2. Regula, scrisă o singură dată în bază ───────────────────────────────
--
-- Oglinda lui `deriveState` din CRM (`src/hooks/useSubscriptionStatus.ts`), în SQL.
-- O singură întrebare: starea lasă înăuntru ŞI mai e plătită ziua de azi?
--
-- ⚠️ E a doua oară când lista asta apare în bază — prima e în
-- `abonamentul_cere_dovada_platii`. Testul `useSubscriptionStatus.test.ts` din CRM ţine
-- lista TypeScript faţă în faţă cu ea; când se schimbă una, se schimbă amândouă.
create or replace function public.abonamentul_da_acces(
  p_status text,
  p_period_end timestamptz,
  p_acum timestamptz default now()
)
returns boolean
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select p_status in ('trial', 'active', 'suspended', 'cancelled')
     and p_period_end is not null
     and p_acum < p_period_end;
$function$;

comment on function public.abonamentul_da_acces(text, timestamptz, timestamptz) is
  'Are firma acces în CRM? Oglinda lui deriveState: starea trebuie să fie una permisivă ŞI ziua de azi să fie încă plătită. Zero zile de graţie (decizia ownerului, 12 aug 2026).';

-- ── 3. Plata şterge numărătoarea, pe loc ───────────────────────────────────
create or replace function public.plata_sterge_numaratoarea()
returns trigger
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  -- Doar când rândul chiar deschide uşa. Un eveniment care nu schimbă accesul
  -- (o poză de facturare, o notă) nu are ce căuta aici.
  if not public.abonamentul_da_acces(new.status, new.current_period_end) then
    return new;
  end if;

  update public.dealerships
     set inactiv_din = null
   where id = new.dealership_id
     and inactiv_din is not null;

  return new;
end;
$function$;

drop trigger if exists trg_plata_sterge_numaratoarea on public.subscriptions;
create trigger trg_plata_sterge_numaratoarea
  after insert or update on public.subscriptions
  for each row execute function public.plata_sterge_numaratoarea();

comment on trigger trg_plata_sterge_numaratoarea on public.subscriptions is
  'Orice plată care redeschide accesul şterge numărătoarea celor 90 de zile, în aceeaşi tranzacţie. Vezi specificaţia din 12 aug 2026.';

-- ── 4. Treaba de noapte pune numărătoarea celor expiraţi ───────────────────
create or replace function public.actualizeaza_numaratoarea_inactivitatii()
returns table(pornite integer, oprite integer)
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_pornite integer := 0;
  v_oprite  integer := 0;
begin
  /* Cel mai nou abonament al fiecărei firme — acelaşi rând pe care îl citeşte şi
     poarta CRM-ului (`order by created_at desc limit 1`). */
  with ultimul as (
    select distinct on (s.dealership_id)
           s.dealership_id, s.status, s.current_period_end
      from public.subscriptions s
     order by s.dealership_id, s.created_at desc
  ),
  -- Se PORNEŞTE pentru cine n-are acces şi n-are deja o numărătoare.
  pornire as (
    update public.dealerships d
       set inactiv_din = u.current_period_end
      from ultimul u
     where u.dealership_id = d.id
       and d.deleted_at is null
       and d.inactiv_din is null
       and not public.abonamentul_da_acces(u.status, u.current_period_end)
       /* Momentul real al expirării, nu ora la care a rulat treaba. Dacă treaba n-a
          rulat trei nopţi, numărătoarea începe tot de când s-a terminat plata. */
       and u.current_period_end is not null
    returning 1
  ),
  -- Se OPRESTE pentru cine are acces. Declanşatorul face asta deja, instantaneu;
  -- aici e doar plasa, pentru rânduri intrate pe alte căi (seed, import, mână).
  oprire as (
    update public.dealerships d
       set inactiv_din = null
      from ultimul u
     where u.dealership_id = d.id
       and d.inactiv_din is not null
       and public.abonamentul_da_acces(u.status, u.current_period_end)
    returning 1
  )
  select (select count(*) from pornire), (select count(*) from oprire)
    into v_pornite, v_oprite;

  return query select v_pornite, v_oprite;
end;
$function$;

comment on function public.actualizeaza_numaratoarea_inactivitatii() is
  'Treaba de noapte: porneşte numărătoarea celor 90 de zile pentru firmele care şi-au pierdut accesul, cu momentul REAL al expirării. Nu şterge nimic — doar ţine socoteala.';

-- Întreţinere: nu are ce căuta la un utilizator logat.
revoke all on function public.actualizeaza_numaratoarea_inactivitatii() from authenticated;

-- ── 5. În fiecare noapte, la 00:20 ─────────────────────────────────────────
-- După `expire-trials-to-target-plan` (00:05), ca să prindă în aceeaşi noapte probele
-- tocmai închise, şi înainte de notificări (00:15 → mutate mai târziu dacă va fi nevoie).
select cron.unschedule('numaratoarea-inactivitatii')
 where exists (select 1 from cron.job where jobname = 'numaratoarea-inactivitatii');

select cron.schedule(
  'numaratoarea-inactivitatii',
  '20 0 * * *',
  $$select public.actualizeaza_numaratoarea_inactivitatii()$$
);
