-- Ecranul de trimitere: două uşi pentru administratorul platformei.
--
-- `trimite_anunt` e închisă pentru `authenticated` dinadins — altfel orice
-- agent logat ar putea trimite mesaje „de la PRIMKRON" tuturor dealerilor.
-- Dar ownerul intră în aplicaţie tot ca `authenticated`, deci îi trebuie o uşă
-- care întâi verifică cine bate şi abia apoi cheamă funcţia dinăuntru.
--
-- Probat pe baza reală, în tranzacţie dată înapoi (22 aug 2026):
--   · adminul, prin uşa nouă  → 6 rânduri scrise
--   · adminul, direct pe `trimite_anunt` → refuzat (42501)
--   · un dealer obişnuit, prin uşa nouă  → refuzat (42501)

create or replace function public.admin_trimite_anunt(
  p_titlu         text,
  p_mesaj         text,
  p_link          text default null,
  p_dealership_id uuid default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_saas_admin(auth.uid()) then
    raise exception 'Doar administratorul platformei poate trimite anunţuri.'
      using errcode = '42501';
  end if;
  return public.trimite_anunt(p_titlu, p_mesaj, p_link, p_dealership_id);
end;
$$;

comment on function public.admin_trimite_anunt(text, text, text, uuid) is
  'Trimite un anunţ PRIMKRON din panoul de administrare. Verifică rolul, apoi cheamă trimite_anunt. Întoarce câţi oameni l-au primit.';

-- Câţi ar primi, dacă apeşi acum. Aceeaşi listă ca la trimitere — nu una
-- scrisă din nou. ⚠️ Există firme ACTIVE cu zero oameni activi (Platinum Test,
-- măsurat 22 aug): fără numărul ăsta pe ecran, ownerul ar apăsa şi ar afla
-- abia după.
create or replace function public.admin_cati_primesc_anuntul(p_dealership_id uuid default null)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_saas_admin(auth.uid()) then
    raise exception 'Doar administratorul platformei poate număra destinatarii.'
      using errcode = '42501';
  end if;
  return (select count(*)::integer from public.destinatarii_anuntului(p_dealership_id));
end;
$$;

comment on function public.admin_cati_primesc_anuntul(uuid) is
  'Câţi oameni ar primi anunţul, înainte de a-l trimite. Aceeaşi listă ca admin_trimite_anunt.';
