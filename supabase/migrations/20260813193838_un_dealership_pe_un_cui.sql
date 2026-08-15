-- Un dealership pe un CUI. Se compară doar cifrele.
--
-- ## Ce se putea întâmpla
--
-- CUI-ul era unic — dar ca ŞIR. „RO231579" şi „231579" sunt aceeaşi firmă
-- pentru ANAF şi două şiruri diferite pentru Postgres, deci treceau amândouă.
-- Doi colegi de la acelaşi dealer ajungeau în două firme separate, fiecare
-- crezând că lucrează în contul comun.
--
-- Iar când ciocnirea CHIAR se întâmpla, `provision_self_serve_dealership` nu
-- se oprea: arunca CUI-ul în tăcere şi punea în loc `TEMP_` lipit de
-- identificatorul omului. Comparaţie: ai venit la hotel cu buletinul, recepţia
-- a văzut că mai e cineva cu acelaşi nume şi te-a trecut în registru drept
-- „Client 4f3a-9b21" — fără să-ţi spună. Ieşea o firmă cu cod inventat, iar
-- factura noastră de abonament pleca cu el la loc de CUI.
--
-- Decizie owner, 13 aug 2026: „dacă avem un DEALERSHIP înregistrat (nu cont de
-- user) cu acel CUI, nu contează că are RO sau nu în faţă, contează cifrele,
-- atunci să nu se poată crea un alt dealership cu acel CUI."
--
-- ## Ce se pune
--
--   1. `cui_cifre(text)` — dezbracă CUI-ul de tot ce nu e cifră. UN SINGUR loc
--      unde se hotărăşte ce înseamnă „acelaşi CUI"; îl folosesc şi lacătul, şi
--      naşterea firmei, şi întrebarea de pe site.
--   2. Un lacăt de unicitate PE CIFRE. Conturile de user nu intră în discuţie:
--      zece oameni se pot înregistra cu acelaşi CUI şi rămân lead-uri. Se
--      ceartă abia pe firmă.
--
-- Codurile provizorii (`TEMP_…`) rămân în afara lacătului: le pune calea de
-- invitaţie din panoul de administrare, unde CUI-ul chiar nu e ştiut încă.
-- Ele NU sunt identităţi — `_identitatea_firmei_pe_fisa` le tratează deja ca
-- pe un gol, deci nu ajung niciodată pe fişa omului.
--
-- ## Măsurat înainte de aplicare
--
--   7 firme, 0 ciocniri pe cifre, 0 coduri inventate → lacătul intră curat.

create or replace function public.cui_cifre(p_cui text)
returns text
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select nullif(regexp_replace(p_cui, '\D', '', 'g'), '')
$$;

comment on function public.cui_cifre(text) is
  'CUI-ul dezbrăcat de tot ce nu e cifră. Singurul loc care hotărăşte ce înseamnă „acelaşi CUI": RO231579 şi 231579 sunt aceeaşi firmă.';

create unique index if not exists dealerships_cui_cifre_unic
  on public.dealerships (public.cui_cifre(cui))
  where cui not like 'TEMP\_%';

comment on index public.dealerships_cui_cifre_unic is
  'Un dealership pe un CUI (decizie owner, 13 aug 2026). Codurile provizorii TEMP_ rămân pe dinafară — nu sunt identităţi.';
