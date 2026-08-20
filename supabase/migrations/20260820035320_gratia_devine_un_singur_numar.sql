-- Trei ceasuri pe acelaşi drum, cu trei răspunsuri diferite.
--
-- # Ce se vedea
--
-- Un dealer căruia i-a picat plata reînnoirii pe 20 august. Owner, 20 aug 2026:
-- „Accesul continuă cu +5 zile după expirarea abonamentului ca și cum, scadența
-- tot 5 zile." Ce spune baza AZI, măsurat, zi cu zi:
--
--   ziua        uşa CRM-ului   `is_active`   ce a cerut ownerul
--   19 aug      deschisă       da            da
--   20 aug      ÎNCHISĂ        da            da     ← uşa se trânteşte în ziua 0
--   24 aug      închisă        da            da
--   25 aug      închisă        da            NU
--   27 aug      închisă        NU            nu     ← al doilea ceas, 7 zile
--
-- Trei ceasuri pe acelaşi perete, arătând ore diferite:
--
--   1. `abonamentul_da_acces` — 0 zile. Uşa se închide fix la `current_period_end`.
--   2. `reconcile_dealership_active_status` — `INTERVAL '7 days'`, scris de mână,
--      de DOUĂ ori, pe `dealerships.is_active`.
--   3. ce a cerut ownerul — 5 zile.
--
-- Ceasul de 7 zile e o rămăşiţă: graţia generală a fost scoasă pe 12 aug 2026
-- („ai platit ai acces, nu ai platit, nu ai acces"), dar reconcilierea n-a fost
-- curăţată atunci. A rămas să dea 7 zile de „firmă activă" cuiva căruia uşa îi
-- era deja închisă.
--
-- # De ce cele două reguli NU se bat cap în cap
--
-- Graţia scoasă pe 12 august era pentru TOŢI — inclusiv pentru cine ANULASE,
-- adică pentru omul care ne spusese limpede că pleacă. Erau 7 zile de CRM pe
-- care nu le cumpărase nimeni.
--
-- Fereastra de acum e altceva: e doar pentru `suspended` — reînnoirea a picat,
-- Stripe încă reîncearcă — şi **nu e gratis**. Îi emitem factura pe luna aia,
-- cu scadenţă exact în ziua când se închide uşa. Plăteşte → rămâne. Nu plăteşte
-- → stornăm factura şi se închide. Nu e un cadou, e un termen de plată.
--
-- De aceea `cancelled` NU primeşte nimic: el nu are ce plăti, şi-a dus luna
-- cumpărată la capăt. Nici `trial` sau `active` — dacă Stripe nu ne-a spus încă
-- „a picat", n-am emis nicio factură cu scadenţă, deci n-are ce ţine uşa.
--
-- # Ce se schimbă
--
-- 1. **UN singur număr**, `public.fereastra_de_gratie()` → `interval '5 days'`.
--    Un număr scris o dată se schimbă o dată; trei numere scrise de mână se
--    schimbă în două locuri şi se uită al treilea. Exact ce s-a întâmplat.
-- 2. `abonamentul_da_acces` îl foloseşte — DOAR pentru `suspended`.
-- 3. `reconcile_dealership_active_status` nu mai are ceas propriu: cheamă
--    ACEEAŞI funcţie ca uşa CRM-ului. Îi dispare şi lista de stări scrisă de
--    mână (`'trial','active','suspended'`), care oricum uitase `cancelled` —
--    adică marca „firmă inactivă" un dealer care mai avea zile plătite.
--
-- # De ce contează
--
-- Dealerului i-a picat cardul într-o dimineaţă. Nu e rău-platnic — i-a expirat
-- cardul, sau banca a cerut confirmare. Până azi îşi găsea CRM-ul încuiat în
-- aceeaşi zi, fără să fi primit vreo factură pe care s-o plătească. De acum are
-- cinci zile şi o factură cu termen: exact cât îi ia să schimbe cardul.
--
-- Vezi `docs/superpowers/specs/2026-08-20-facturarea-abonamentelor-legata-de-stripe-design.md`.

/* Fereastra de plată de după expirarea perioadei plătite.
   ⚠️ Numărul ăsta trăieşte şi în TypeScript (`src/lib/subscription/gratie.ts`).
   Proba `gratia_e_un_singur_numar.test.ts` compară cele două şi cade dacă
   derivează. */
create or replace function public.fereastra_de_gratie()
returns interval
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select interval '5 days';
$function$;

comment on function public.fereastra_de_gratie() is
  'Câte zile de acces primeşte un abonament SUSPENDAT (reînnoirea a picat) peste perioada plătită. Egală cu termenul de plată de pe factura emisă atunci. Un singur număr, într-un singur loc.';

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
     and p_acum < p_period_end
         /* Fereastra e DOAR pentru plata picată. `cancelled` şi-a dus luna
            cumpărată la capăt şi pleacă; `trial`/`active` n-au nicio factură
            cu scadenţă care să ţină uşa deschisă. */
         + case when p_status = 'suspended'
                then public.fereastra_de_gratie()
                else interval '0'
           end;
$function$;

create or replace function public.reconcile_dealership_active_status()
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  /* a) Stinge firmele fără niciun abonament care mai dă acces.
        🟥 Aici era `status IN ('trial','active','suspended') AND
        current_period_end + INTERVAL '7 days' > now()` — al treilea ceas, şi o
        listă de stări care uitase `cancelled`. Acum e aceeaşi întrebare pe care
        o pune uşa CRM-ului, pusă în acelaşi fel. */
  update public.dealerships d
     set is_active = false
   where d.is_active = true
     and d.deleted_at is null
     and not exists (
       select 1 from public.subscriptions s
        where s.dealership_id = d.id
          and public.abonamentul_da_acces(s.status, s.current_period_end)
     );

  -- b) Reaprinde-le pe cele care AU un abonament viu (reparare de derivă).
  update public.dealerships d
     set is_active = true
   where d.is_active = false
     and d.deleted_at is null
     and exists (
       select 1 from public.subscriptions s
        where s.dealership_id = d.id
          and public.abonamentul_da_acces(s.status, s.current_period_end)
     );

  -- c) Şterge-le pe cele stinse de ≥ 90 de zile (neschimbat).
  update public.dealerships d
     set deleted_at = now()
   where d.is_active = false
     and d.deleted_at is null
     and exists (
       select 1 from public.subscriptions s
        where s.dealership_id = d.id
          and s.status in ('expired', 'cancelled')
          and s.current_period_end < now() - interval '90 days'
     )
     and not exists (
       select 1 from public.subscriptions s
        where s.dealership_id = d.id
          and s.status in ('trial', 'active')
     );
end;
$function$;
