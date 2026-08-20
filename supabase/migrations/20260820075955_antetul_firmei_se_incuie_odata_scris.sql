-- Antetul de pe factură se completează O DATĂ şi rămâne.
--
-- # Hotărârea ownerului (20 aug 2026)
--
-- „Avem nevoie sa stim ca odata setate niste date, ele raman acolo neputand fi
-- modificate. Daca vor modificari la firma sau facturi/documente, ne cauta pe
-- noi."
--
-- I-am spus concernul — un dealer care îşi mută sediul n-ar mai putea corecta
-- adresa de pe propriile facturi, iar Codul fiscal cere adresa reală a
-- furnizorului. Ownerul a reafirmat de două ori. Uşa de scăpare e echipa
-- Primkron, aceeaşi ca pentru denumire şi CUI.
--
-- # Ce se vedea înainte
--
-- Probat pe bază ca PROPRIETAR real, după onboarding terminat:
--
--   adresa         : SE POATE SCHIMBA
--   reg. comerţ    : SE POATE SCHIMBA
--   capital social : SE POATE SCHIMBA
--   contul bancar  : SE POATE SCHIMBA
--   telefon/email  : SE POATE SCHIMBA
--   denumire, CUI  : blocate (singurele, din 12 aug)
--
-- Adică tot antetul care ajunge pe factură se putea rescrie oricând.
--
-- # Regula
--
-- **Un câmp GOL se poate completa. Un câmp deja SCRIS nu se mai schimbă.**
--
-- Nu „încui tot la sfârşitul onboarding-ului\" — asta ar fi fost o capcană,
-- măsurată: 4 din 6 dealeri n-au capital social completat, iar doi n-au nimic.
-- Încuiate goale, ar fi rămas fără drept de a emite vreo factură (poarta
-- `antetul_legal_lipsa` cere capitalul), fără nicio cale de reparaţie.
--
-- Merge şi cu marcajele provizorii de la provizionare: un CUI `TEMP_…` sau o
-- denumire „Companie nouă" numără drept GOL, deci se pot completa o dată.
--
-- # Ce NU se încuie, anume
--
-- **Doar PRIMUL cont bancar** e îngheţat — ăla ajunge pe factură. Al doilea, al
-- treilea se pot adăuga oricând: nu schimbă ce scrie pe hârtie, iar conturile
-- multiple sunt o funcţie livrată.
--
-- Cât ţine onboarding-ul, omul îşi corectează liber ce a greşit la tastat.
--
-- # Probat pe bază, în tranzacţii ANULATE
--
--   adresa (scrisă)               : BLOCAT ✔
--   capitalul (gol azi)           : se poate completa ✔
--   telefonul (scris)             : BLOCAT ✔
--   salvare care nu atinge antetul: trece ✔
--   staff Primkron schimbă adresa : MERGE ✔
--   dealerul ADAUGĂ al 2-lea cont : MERGE ✔
--   dealerul SCHIMBĂ primul cont  : BLOCAT ✔
--
-- # De ce contează
--
-- Cele 23 de facturi de maşină poartă antetul dealerului. Îngheţarea pe ACT
-- exista deja — ce e pe hârtie nu se schimbă. Asta e stratul al doilea: nici
-- fişa din care se copiază nu se mai mişcă, deci două facturi din luni diferite
-- nu mai pot ieşi cu date diferite fără ca cineva de la Primkron să ştie.

create or replace function public._antetul_firmei_se_incuie_odata_scris()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare
  v_blocate text[] := '{}';
  v_cont_vechi jsonb := old.bank_accounts -> 0;
  v_cont_nou   jsonb := new.bank_accounts -> 0;
begin
  /* Nimic din antet nu s-a mişcat: ieşim imediat. Declanşatorul nu are voie să
     coste ceva la fiecare salvare de altă coloană. */
  if new.company_name   is not distinct from old.company_name
     and new.cui        is not distinct from old.cui
     and new.reg_commerce is not distinct from old.reg_commerce
     and new.address    is not distinct from old.address
     and new.city       is not distinct from old.city
     and new.county     is not distinct from old.county
     and new.postal_code is not distinct from old.postal_code
     and new.phone      is not distinct from old.phone
     and new.email      is not distinct from old.email
     and new.capital_social is not distinct from old.capital_social
     and v_cont_nou     is not distinct from v_cont_vechi then
    return new;
  end if;

  -- Migrări, cheia de server, RPC-uri SECURITY DEFINER: trec.
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  -- Uşa de scăpare: echipa Primkron. „Ne cauţi pe noi."
  if public.is_saas_admin(auth.uid()) then
    return new;
  end if;

  /* Cât ţine onboarding-ul, omul îşi corectează liber ce a greşit la tastat.
     Lipsa rândului de progres numără tot ca neterminat. */
  if not exists (
    select 1 from public.onboarding_progress op
     where op.dealership_id = old.id and op.is_complete
  ) then
    return new;
  end if;

  /* De aici încolo: un câmp GOL se poate completa o dată; un câmp deja SCRIS nu
     se mai schimbă. „Odată setate, rămân acolo." */

  if coalesce(trim(old.company_name), '') not in ('', 'Companie nouă')
     and new.company_name is distinct from old.company_name then
    v_blocate := v_blocate || 'denumirea firmei';
  end if;

  if coalesce(trim(old.cui), '') <> '' and old.cui not like 'TEMP\_%'
     and new.cui is distinct from old.cui then
    v_blocate := v_blocate || 'CUI-ul';
  end if;

  if coalesce(trim(old.reg_commerce), '') <> ''
     and new.reg_commerce is distinct from old.reg_commerce then
    v_blocate := v_blocate || 'numărul din registrul comerţului';
  end if;

  if coalesce(trim(old.address), '') <> ''
     and new.address is distinct from old.address then
    v_blocate := v_blocate || 'adresa';
  end if;

  if coalesce(trim(old.city), '') <> ''
     and new.city is distinct from old.city then
    v_blocate := v_blocate || 'oraşul';
  end if;

  if coalesce(trim(old.county), '') <> ''
     and new.county is distinct from old.county then
    v_blocate := v_blocate || 'judeţul';
  end if;

  if coalesce(trim(old.postal_code), '') <> ''
     and new.postal_code is distinct from old.postal_code then
    v_blocate := v_blocate || 'codul poştal';
  end if;

  if coalesce(trim(old.phone), '') <> ''
     and new.phone is distinct from old.phone then
    v_blocate := v_blocate || 'telefonul';
  end if;

  if coalesce(trim(old.email), '') <> ''
     and new.email is distinct from old.email then
    v_blocate := v_blocate || 'e-mailul';
  end if;

  if old.capital_social is not null and old.capital_social > 0
     and new.capital_social is distinct from old.capital_social then
    v_blocate := v_blocate || 'capitalul social';
  end if;

  /* Doar PRIMUL cont bancar e îngheţat — ăla ajunge pe factură. Al doilea,
     al treilea, se pot adăuga oricând: nu schimbă ce scrie pe hârtie. */
  if v_cont_vechi is not null and v_cont_nou is distinct from v_cont_vechi then
    v_blocate := v_blocate || 'contul bancar de pe factură';
  end if;

  if array_length(v_blocate, 1) is null then
    return new;
  end if;

  raise exception
    'Datele de pe factură nu se mai schimbă odată completate: %. Scrie-ne la office@primkron.ro şi le modificăm noi.',
    array_to_string(v_blocate, ', ')
    using errcode = 'insufficient_privilege',
          hint = 'Câmpurile încă goale se pot completa oricând. Cele deja scrise apar pe acte emise, de aceea se schimbă doar prin echipa Primkron.';
end;
$function$;

comment on function public._antetul_firmei_se_incuie_odata_scris() is
  'Antetul de pe factură (denumire, CUI, reg. com., sediu, contact, capital, primul cont bancar) se completează o dată şi rămâne. Golurile se pot umple; ce e scris se schimbă doar prin echipa Primkron.';

drop trigger if exists dealerships_identity_lock on public.dealerships;
create trigger dealerships_antetul_se_incuie
  before update on public.dealerships
  for each row execute function public._antetul_firmei_se_incuie_odata_scris();

drop function if exists public._dealerships_block_identity_change();
