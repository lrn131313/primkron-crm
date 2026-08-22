-- A bătut fiecare ceas de noapte, şi a bătut cu bine?
--
-- ## De ce
--
-- Un ceas oprit şi un ceas care lucrează fără să spună nimic arată LA FEL de
-- pe margine. Măsurat pe 22 aug 2026: `stornarea-facturilor-neplatite` picase
-- la fiecare rulare de când exista (propria ei poartă îl refuza), iar nimeni
-- n-ar fi aflat până când un dealer ar fi întrebat de ce n-a primit stornarea.
--
-- Şi nu e primul: `notify_overdue_tasks` şi `check_itp_rca_expiring` nu erau
-- legate de niciun ceas — le-a găsit tot o numărătoare, nu o alarmă.
--
-- Comparaţie: ai şapte ceasuri deşteptătoare în casă şi nu te-ai uitat
-- niciodată dacă vreunul chiar sună. Unul e stricat de trei săptămâni.
--
-- ## Ce spune
--
-- Pentru fiecare treabă din `cron.job`: când a rulat ultima oară, cum s-a
-- terminat, câte eşecuri are în urmă şi de cât timp n-a mai bătut. Verdictul e
-- scurt: „a picat", „n-a rulat niciodată", „tace de prea mult" sau „bate".
--
-- `tacere_ore` se compară cu răgazul aşteptat, luat din orarul însuşi: o treabă
-- din oră în oră are alt prag decât una zilnică. Nu se scrie de mână — se
-- citeşte din prima coloană a orarului.
--
-- ## Ce NU acoperă
--
-- Nu ştie dacă treaba a făcut ce trebuia, doar că n-a crăpat. Un ceas care
-- rulează cu succes şi nu găseşte nimic de făcut arată identic cu unul care ar
-- fi trebuit să găsească.

create or replace function public.ceasurile_de_noapte()
returns table (
  treaba        text,
  orar          text,
  pornita       boolean,
  ultima_rulare timestamptz,
  ultima_stare  text,
  esecuri       integer,
  tacere_ore    numeric,
  verdict       text
)
language sql
stable
security definer
set search_path = ''
as $$
  with ultima as (
    select d.jobid,
           max(d.start_time) as cand,
           (array_agg(d.status order by d.start_time desc))[1] as stare,
           count(*) filter (where d.status <> 'succeeded')::int as esecuri
      from cron.job_run_details d
     group by d.jobid
  ),
  cu_ragaz as (
    select j.jobid, j.jobname::text as treaba, j.schedule::text as orar, j.active,
           u.cand, u.stare, coalesce(u.esecuri, 0) as esecuri,
           -- Răgazul îngăduit, citit din orar: „*/N * * * *" = la N minute,
           -- „0 * * * *" = din oră în oră, orice altceva = zilnic.
           case
             when j.schedule like '%/%' and split_part(j.schedule, ' ', 2) = '*' then 2
             when split_part(j.schedule, ' ', 2) = '*' then 3
             else 26
           end as ragaz_ore
      from cron.job j
      left join ultima u on u.jobid = j.jobid
  )
  select c.treaba, c.orar, c.active, c.cand, c.stare, c.esecuri,
         round(extract(epoch from (now() - c.cand)) / 3600.0, 1),
         case
           when not c.active                          then 'oprita din orar'
           when c.cand is null                        then 'n-a rulat NICIODATA'
           when c.stare <> 'succeeded'                then 'ultima rulare A PICAT'
           when now() - c.cand > (c.ragaz_ore || ' hours')::interval
                                                      then 'tace de prea mult'
           else 'bate'
         end
    from cu_ragaz c
   order by c.treaba;
$$;

comment on function public.ceasurile_de_noapte() is
  'Starea fiecărei trebi din pg_cron: ultima rulare, cum s-a terminat, de cât timp tace. Doar service_role.';

revoke all on function public.ceasurile_de_noapte() from authenticated;
