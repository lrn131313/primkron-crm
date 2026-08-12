-- Lista stărilor care dau acces, într-un singur loc
-- ============================================================================
--
-- Migrarea de dinainte (`numaratoarea_inactivitatii`) a scris a DOUA oară în bază lista
-- `('trial','active','suspended','cancelled')` — o dată în
-- `abonamentul_cere_dovada_platii`, o dată în `abonamentul_da_acces`.
--
-- Două copii ale aceleiaşi liste, fără nimic care să le lege, e fix clasa de bug care
-- ne-a costat de şapte ori într-o săptămână. O consolidăm cât e proaspătă, nu peste trei
-- luni când una dintre ele va fi rămas în urmă.
--
-- Rămân trei locuri în total: aici (bază), `deriveState` (CRM) şi `stareAbonament`
-- (site). Testul `useSubscriptionStatus.test.ts` ţine lista TypeScript faţă în faţă cu
-- cea de aici.

create or replace function public.stare_cu_acces(p_status text)
returns boolean
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select p_status in ('trial', 'active', 'suspended', 'cancelled');
$function$;

comment on function public.stare_cu_acces(text) is
  'SINGURUL loc din bază unde scrie ce stări de abonament dau acces. Oglinda lui ACTIVE_STATES din CRM. Nu duplica lista — cheamă funcţia asta.';

-- „Are acces ACUM": starea permite ŞI ziua de azi e încă plătită.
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
  select public.stare_cu_acces(p_status)
     and p_period_end is not null
     and p_acum < p_period_end;
$function$;

-- Garda plăţii: aceeaşi listă, acum citită din acelaşi loc.
create or replace function public.abonamentul_cere_dovada_platii()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $function$
begin
  -- Stările în care omul intră în CRM — vezi `stare_cu_acces`.
  if not public.stare_cu_acces(new.status) then
    return new;
  end if;

  -- Dovada 1: au intrat bani.
  if new.activated_at is not null then
    return new;
  end if;

  -- Dovada 2: e o probă anume, cu termen scris.
  if new.status = 'trial' and new.trial_ends_at is not null then
    return new;
  end if;

  /* Rândurile vechi rămân neatinse — sunt dealeri intraţi prin seed, înainte
     ca regula să existe. Le lăsăm în pace atâta timp cât nu li se deschide uşa
     mai departe: nu reparăm trecutul, dar nu-l lăsăm nici să crească. */
  if tg_op = 'UPDATE'
     and public.stare_cu_acces(old.status)
     and new.current_period_end <= old.current_period_end then
    return new;
  end if;

  /* Aici se deschide uşa ACUM, fără motiv scris. Dacă o deschide Primkron, e o
     decizie de om — o notăm, ca rândul să nu rămână fără explicaţie.
     Pe calea Stripe (`service_role`) `auth.uid()` e gol, deci asta nu se
     aplică: acolo dovada rămâne plata. */
  if public.has_role(auth.uid(), 'saas_admin'::public.app_role) then
    new.activated_at := now();
    return new;
  end if;

  raise exception
    'Abonament fără dovada plăţii: starea „%" dă acces, dar rândul nu are nici activated_at, nici o probă cu termen.',
    new.status
    using errcode = '23514',
          hint = 'Plata scrie activated_at. O probă scrie trial_ends_at. Altfel, starea trebuie să fie expired.';
end;
$function$;
