-- Regula probei raspundea „nu stiu" in loc de „nu", iar „cine NU e in proba" iesea GOALA.
--
-- Ce se vedea
-- -----------
-- Intrebi baza „cati dealeri NU sunt in proba data de noi?". Sunt 6, toti
-- platitori normali. Raspunsul masurat: 0. Nu eroare, nu avertisment — zero.
--
-- De ce se intampla
-- -----------------
-- `e_proba_data_de_noi` (regula „e o proba data de noi?") compara rubrica
-- `motiv` cu cuvantul 'acordat'. Cand rubrica e goala (NULL — „nu s-a scris
-- nimic aici"), comparatia nu da nici da, nici nu: da NULL, adica „nu stiu".
-- Si `nu stiu AND orice` ramane „nu stiu".
--
-- Comparatie: intrebi paznicul „omul asta are permis?" si el, in loc sa spuna
-- „nu", ridica din umeri. Cand intrebi apoi „cine NU are permis?", ridicatul
-- din umeri nu intra in nicio lista — nici la „are", nici la „n-are".
--
-- Toate cele 6 abonamente vii au `motiv` gol, deci TOATE ridicau din umeri.
-- Numaratorile noastre (`WHERE e_proba_data_de_noi(...)`) au iesit corecte din
-- noroc: Postgres trateaza „nu stiu" ca „nu" cand filtreaza. Dar geamanul din
-- interfata, `eProbaDataDeNoi` din `src/lib/subscription/probaDataDeNoi.ts`,
-- raspunde limpede `false`. Doua raspunsuri diferite la aceeasi intrebare —
-- si primul filtru negat scris candva ar fi taiat pe tacute toti dealerii.
--
-- Reparatia
-- ---------
-- `coalesce(p_motiv, '')` — rubrica goala se citeste ca text gol, care nu e
-- 'acordat', deci raspunsul e `false`. Fara ridicat din umeri.
--
-- De ce conteaza pentru dealer: rapoartele care intreaba „cine plateste normal"
-- raspund cu dealerii adevarati, nu cu o lista goala.

create or replace function public.e_proba_data_de_noi(
  p_motiv       text,
  p_status      text,
  p_period_end  timestamptz
) returns boolean
language sql
immutable
set search_path to 'public', 'pg_temp'
as $function$
  select coalesce(p_motiv, '') = 'acordat'
     and public.abonamentul_da_acces(p_status, p_period_end)
$function$;

comment on function public.e_proba_data_de_noi(text, text, timestamptz) is
  'Adevarat doar pentru o proba PE CARE AM DAT-O NOI si care inca tine. '
  'Raspunde intotdeauna da/nu — niciodata NULL — ca sa se poata si nega. '
  'Geaman in interfata: eProbaDataDeNoi din src/lib/subscription/probaDataDeNoi.ts.';
