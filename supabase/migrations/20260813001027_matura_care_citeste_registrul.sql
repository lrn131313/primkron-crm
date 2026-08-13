-- Mătura. Citeşte registrul şi atât — nu ştie nimic pe de rost.
--
-- Până azi erau trei mături, fiecare cu regula ei scrisă în altă parte:
-- `prune_old_notifications` (o funcţie), `cleanup-stripe-events` (o comandă
-- scrisă direct în cron) şi cele două de linkuri. Ca să afli cât ţinem ceva,
-- trebuia să le citeşti pe toate. Acum regula stă în `registrul_pastrarii`, iar
-- mătura o execută.
--
-- ## Trei încuietori, fiindcă asta ŞTERGE
--
-- 1. **Rulare în gol implicită.** `curata_dupa_registru()` fără argumente doar
--    NUMĂRĂ. Ca să şteargă, trebuie cerut anume: `curata_dupa_registru(false)`.
-- 2. **Munca dealerului nu poate ajunge aici.** Constrângerea din registru
--    interzice un termen pe clasa `dealer`; mătura mai verifică o dată, în
--    mers, şi sare peste orice rând care ar avea şi clasa `dealer`, şi termen.
--    Două lacăte pe aceeaşi uşă, fiindcă greşeala asta n-are cale de întoarcere.
-- 3. **Predicatele se cern.** `conditie` intră în SQL construit din mers. Masa
--    e scrisă doar de `service_role` şi n-are nicio politică RLS, deci nu e
--    intrare de la utilizator — dar un `;` sau un `--` strecurat acolo ar fi
--    altă comandă. Se refuză din start.
--
-- ## De ce şterge pe bucăţi
--
-- Un `delete` peste o masă mare ţine lacătul minute întregi şi opreşte
-- aplicaţia. Aici se taie câte 5.000 de rânduri, în paşi. Azi mesele sunt mici
-- (2.700 de rânduri la cea mai mare), dar peste doi ani `activity_log` va avea
-- sute de mii — şi atunci nu vrei să afli asta din reclamaţii.
--
-- Comparaţie: goleşti magazia cu roaba, nu răstorni tot raftul deodată.
--
-- ## Probat, în tranzacţii date înapoi
--
--   ✅ un rând de acum 20 de luni în `login_history` → numărat de mătură
--   ✅ mătura pe bune: 3 rânduri vechi şterse, 389 recente NEATINSE
--   🟥 lacătul 2: cu constrângerea SCOASĂ dinadins şi ceas pus pe `customers`
--      (clasa dealer) → „customers/implicita: clasa dealer" la sărite, zero şterse
--   🟥 lacătul 3: `conditie` = 'true; drop table public.customers' →
--      „login_history/implicita: condiţie suspectă", zero şterse
--
-- Şi în producţie: prima rulare pe bune a tăiat 14 rânduri din `cui_cache`
-- (răspunsuri de la registrul firmelor mai vechi de 3 luni, pe care funcţia de
-- căutare oricum le ignoră după 30 de zile). A doua rulare: 0. Clienţii,
-- logările şi notificările — neatinse.

create or replace function public.curata_dupa_registru(p_in_gol boolean default true)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  r        record;
  v_prag   timestamptz;
  v_unde   text;
  v_cate   bigint;
  v_pas    bigint;
  v_total  bigint := 0;
  v_raport jsonb  := '{}'::jsonb;
  v_sarite jsonb  := '[]'::jsonb;
begin
  for r in
    select masa, regula, clasa, termen_luni, coloana_data, conditie
      from public.registrul_pastrarii
     where termen_luni is not null
     order by masa, regula
  loop
    -- lacătul 2: munca dealerului nu se atinge, orice ar scrie în registru
    if r.clasa = 'dealer' then
      v_sarite := v_sarite || to_jsonb(r.masa || '/' || r.regula || ': clasa dealer');
      continue;
    end if;

    -- lacătul 3: predicatul nu are voie să fie o a doua comandă
    if r.conditie is not null and (r.conditie like '%;%' or r.conditie like '%--%') then
      v_sarite := v_sarite || to_jsonb(r.masa || '/' || r.regula || ': condiţie suspectă');
      continue;
    end if;

    v_prag := now() - (r.termen_luni || ' months')::interval;
    v_unde := format('%I < %L', r.coloana_data, v_prag)
              || coalesce(' and (' || r.conditie || ')', '');

    if p_in_gol then
      execute format('select count(*) from public.%I t where %s', r.masa, v_unde)
        into v_cate;
    else
      v_cate := 0;
      loop
        execute format(
          'with de_taiat as (select ctid from public.%I t where %s limit 5000) '
          'delete from public.%I x using de_taiat d where x.ctid = d.ctid',
          r.masa, v_unde, r.masa);
        get diagnostics v_pas = row_count;
        v_cate := v_cate + v_pas;
        exit when v_pas = 0;
      end loop;
    end if;

    if v_cate > 0 then
      v_raport := v_raport || jsonb_build_object(r.masa || '/' || r.regula, v_cate);
      v_total := v_total + v_cate;
    end if;
  end loop;

  return jsonb_build_object(
    'in_gol', p_in_gol,
    'randuri', v_total,
    'pe_reguli', v_raport,
    'sarite', v_sarite,
    'cand', now()
  );
end;
$$;

comment on function public.curata_dupa_registru(boolean) is
  'Mătura pe ceasurile din `registrul_pastrarii`. Fără argument = rulare în gol (doar numără). `false` = şterge pe bune.';

revoke all on function public.curata_dupa_registru(boolean) from public;
revoke all on function public.curata_dupa_registru(boolean) from anon;
revoke all on function public.curata_dupa_registru(boolean) from authenticated;
