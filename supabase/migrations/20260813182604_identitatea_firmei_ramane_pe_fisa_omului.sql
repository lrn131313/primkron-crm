-- Identitatea firmei rămâne pe fişa omului, ca să nu piară odată cu firma.
--
-- ## Ce se vede azi
--
-- La ziua 90, unui dealer care n-a mai plătit i se şterg datele. Patronul rămâne
-- cu contul şi cu fişa lui, dar FĂRĂ firmă — iar CUI-ul şi denumirea trăiau
-- numai pe rândul firmei, care tocmai a fost şters. Deci ştim că omul există,
-- dar nu mai ştim al cui dealer era. Ownerul, 13 aug: „noi trebuie să îl avem CA
-- LEAD, adică cu toate datele pe care le-a folosit când s-a înregistrat,
-- INCLUSIV CUI ŞI FIRMA, ca să ştim cine este, de la ce dealership."
--
-- ## Unde se pune, şi de ce anume acolo
--
-- Pe `public.profiles`. E singurul rând pe care ştergerea îl păstrează ANUME:
-- `sterge_datele_firmei` îi ia patronului rolul şi îi goleşte `dealership_id`,
-- dar nu-i şterge fişa. Verificat în definiţia funcţiei: `dealership_id` e
-- SINGURA coloană din `profiles` pe care o atinge.
--
-- Nu într-o masă nouă de lead-uri: ar fi un al treilea adevăr lângă fişă şi
-- firmă, care poate rămâne în urmă. Nu în însemnările contului
-- (`raw_user_meta_data`): alea sunt ce a scris omul la ÎNSCRIERE, le poate
-- rescrie din browser, şi nu se actualizează când firma îşi corectează datele.
--
-- ## Sămânţă vs. adevăr
--
-- Ownerul: „firma se naşte cu detaliile completate la onboarding, după
-- finalizarea onboarding-ului. Ca în onboarding poate mai apar modificări."
--
-- Deci ce scrie la înscriere e SĂMÂNŢA (identifică omul, precompletează);
-- adevărul firmei e ce iese din configurare. Copia de pe fişă urmează adevărul,
-- nu sămânţa — de aceea se ia din `dealerships`, nu din însemnări.
--
-- ## 🟥 Regula care nu se încalcă: copia SE SCRIE, NU SE ŞTERGE NICIODATĂ
--
-- Fiecare scriere e `coalesce(valoarea_nouă, valoarea_veche)`. Motivul e o
-- capcană măsurată: ştergerea de la 90 de zile începe cu
-- `UPDATE profiles SET dealership_id = NULL`. O sincronizare naivă
-- („recalculează identitatea firmei omului") ar citi NULL şi ar goli copia FIX
-- în clipa în care omul devine lead — adică ar strica exact lucrul pe care e
-- pusă să-l păzească.
--
-- Comparaţie: e ca numele de pe cutia poştală. Când te muţi, se scoate
-- soneria, nu numele — altfel poştaşul nu mai ştie cine a stat acolo.
--
-- ## De ce TREI uşi, nu una
--
-- Ordinea din cele trei funcţii care nasc un dealer (măsurată, nu presupusă):
--
--     INSERT INTO dealerships …            ← firma există, dar n-are încă patron
--     INSERT/UPDATE profiles …             ← abia acum fişa arată spre firmă
--     INSERT INTO user_roles ('owner')     ← abia acum omul E patron
--
-- Un declanşator pus DOAR pe `dealerships` s-ar aprinde la primul rând, n-ar
-- găsi niciun patron şi ar lăsa copia goală la fiecare cont nou. Aşa că:
--
--   1. pe `dealerships`, la INSERT sau la schimbarea identităţii → prinde pasul
--      1 din configurare, Setările, pagina `/cont` de pe site, panoul de admin;
--   2. pe `user_roles`, când cineva devine patron → prinde toate cele trei căi
--      de provizionare (e ultima scriere din triplet);
--   3. pe `profiles`, când fişa se leagă de o firmă → plasa pentru cazul în care
--      uşa 2 TACE. Ambele funcţii care dau rolul de patron îl dau doar dacă nu-l
--      are deja: `acorda_plan` prin `on conflict (user_id, role)`,
--      `accept_dealership_invitation` prin `if not exists`. Când rândul nu se
--      inserează, declanşatorul AFTER INSERT nu se aprinde — deci un om care e
--      deja patron şi primeşte o firmă n-ar fi prins de nicio altă uşă.
--
--      (Prima variantă a comentariului ăstuia spunea că uşa 3 prinde ramura
--      veche din `accept_dealership_invitation`. Greşit: ramura aia leagă fişa
--      fără să scrie vreun rol, deci copia n-ar avea pe cine să scrie.)
--
-- Declanşatorul de pe `dealerships` ascultă ANUME `OF cui, company_name`. Fără
-- lista de coloane, s-ar aprinde la fiecare dintre cele 8 căi care ating firma
-- fără să-i schimbe identitatea — inclusiv la fiecare e-mail livrat.
--
-- ## Ce NU s-a făcut, şi de ce
--
-- NU s-a pus niciun declanşator pe `auth.users`. Tentaţia era ca fiecare cont
-- să primească fişă de la înscriere, ca lead-ul să aibă un singur chip. Trei
-- motive măsurate împotrivă:
--   · `profiles.full_name` e NOT NULL fără implicit, iar 3 din 9 conturi n-au
--     niciun nume în însemnări — un declanşator naiv ar fi picat pe o treime
--     din înscrieri, iar o eroare acolo opreşte crearea contului cu totul;
--   · „n-are fişă" e limbajul în care aplicaţia spune deja „ăsta n-are ce căuta
--     aici" (`AuthProvider`) — dându-i tuturor fişă, paza aia devine cod mort;
--   · nu e nevoie: lead-ul care n-a plătit niciodată îşi are identitatea în
--     însemnările de la înscriere, iar lista de lead-uri le citeşte deja acolo.
--     Fişa trebuie să ţină minte doar pentru cel care A FOST dealer.
--
-- ## Probat, în tranzacţii date înapoi
--
--   ✅ pasul 1 din configurare scrie CUI-ul → apare pe fişa patronului
--   ✅ firma îşi corectează denumirea → copia se actualizează
--   🟥 control negativ: firma primeşte `cui = NULL` → copia RĂMÂNE, nu se goleşte
--   🟥 control negativ: ştergerea de la 90 de zile → copia supravieţuieşte întreagă
--   ✅ o cale care atinge firma fără identitate (numărătoarea inactivităţii) nu
--      declanşează nicio scriere în `profiles`

-- ── 1. Cele două coloane ────────────────────────────────────────────────────
alter table public.profiles
  add column if not exists cui_firma      text,
  add column if not exists denumire_firma text;

comment on column public.profiles.cui_firma is
  'CUI-ul firmei omului, copiat din `dealerships`. Rămâne şi după ce firma se şterge, ca el să fie lead cu identitate. Se SCRIE, nu se şterge niciodată.';
comment on column public.profiles.denumire_firma is
  'Denumirea firmei omului, copiată din `dealerships`. Aceleaşi reguli ca `cui_firma`.';

-- ── 2. Copierea, într-un singur loc ─────────────────────────────────────────
create or replace function public._identitatea_firmei_pe_fisa(p_dealership_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_cui      text;
  v_denumire text;
begin
  if p_dealership_id is null then
    return;
  end if;

  select nullif(trim(d.cui), ''), nullif(trim(d.company_name), '')
    into v_cui, v_denumire
    from public.dealerships d
   where d.id = p_dealership_id;

  -- Firma nu (mai) există. Copia de pe fişă rămâne exact cum e.
  if not found then
    return;
  end if;

  -- coalesce = copia se scrie, nu se şterge. Vezi capcana din antet.
  update public.profiles p
     set cui_firma      = coalesce(v_cui,      p.cui_firma),
         denumire_firma = coalesce(v_denumire, p.denumire_firma)
   where p.dealership_id = p_dealership_id
     and exists (select 1 from public.user_roles ur
                  where ur.user_id = p.id and ur.role = 'owner'::public.app_role)
     and (p.cui_firma      is distinct from coalesce(v_cui,      p.cui_firma)
       or p.denumire_firma is distinct from coalesce(v_denumire, p.denumire_firma));
end;
$$;

comment on function public._identitatea_firmei_pe_fisa(uuid) is
  'Copiază CUI-ul şi denumirea firmei pe fişele patronilor ei. Nu goleşte niciodată o copie existentă.';

revoke all on function public._identitatea_firmei_pe_fisa(uuid) from public;
revoke all on function public._identitatea_firmei_pe_fisa(uuid) from anon;
revoke all on function public._identitatea_firmei_pe_fisa(uuid) from authenticated;

-- ── 3. Uşa 1: firma se naşte sau îşi schimbă identitatea ────────────────────
create or replace function public.trg_identitate_din_firma()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._identitatea_firmei_pe_fisa(NEW.id);
  return null;
end;
$$;

drop trigger if exists dealerships_identitate_pe_fisa on public.dealerships;
create trigger dealerships_identitate_pe_fisa
  after insert or update of cui, company_name on public.dealerships
  for each row execute function public.trg_identitate_din_firma();

-- ── 4. Uşa 2: cineva devine patron ──────────────────────────────────────────
create or replace function public.trg_identitate_la_rol_de_patron()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_firma uuid;
begin
  select p.dealership_id into v_firma
    from public.profiles p where p.id = NEW.user_id;
  perform public._identitatea_firmei_pe_fisa(v_firma);
  return null;
end;
$$;

drop trigger if exists user_roles_identitate_pe_fisa on public.user_roles;
create trigger user_roles_identitate_pe_fisa
  after insert on public.user_roles
  for each row when (NEW.role = 'owner'::public.app_role)
  execute function public.trg_identitate_la_rol_de_patron();

-- ── 5. Uşa 3: fişa se leagă de o firmă ──────────────────────────────────────
-- Se aprinde DOAR când fişa capătă o firmă, niciodată când o pierde. Aşa,
-- pasul de dezlipire din ştergerea de la 90 de zile trece pe lângă ea.
create or replace function public.trg_identitate_la_legare_de_firma()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._identitatea_firmei_pe_fisa(NEW.dealership_id);
  return null;
end;
$$;

drop trigger if exists profiles_identitate_pe_fisa on public.profiles;
create trigger profiles_identitate_pe_fisa
  after update of dealership_id on public.profiles
  for each row when (NEW.dealership_id is not null
                 and NEW.dealership_id is distinct from OLD.dealership_id)
  execute function public.trg_identitate_la_legare_de_firma();

-- ── 6. Patronii de acum ─────────────────────────────────────────────────────
-- Nu e ghicit: valorile se copiază din rândul firmei lui, care există.
update public.profiles p
   set cui_firma      = coalesce(nullif(trim(d.cui), ''),          p.cui_firma),
       denumire_firma = coalesce(nullif(trim(d.company_name), ''), p.denumire_firma)
  from public.dealerships d
 where d.id = p.dealership_id
   and exists (select 1 from public.user_roles ur
                where ur.user_id = p.id and ur.role = 'owner'::public.app_role);
