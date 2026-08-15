-- Nu mai inventăm niciun cod. `TEMP_` moare de tot.
--
-- ## De ce a existat vreodată
--
-- În bază, căsuţa „CUI" a unei firme e OBLIGATORIE şi UNICĂ. O firmă nu se
-- poate naşte cu ea goală.
--
-- Iar pe drumul prin invitaţie — când NOI invităm un dealer din panou — firma
-- se naşte în clipa în care omul acceptă invitaţia. Moment în care nimeni nu
-- l-a întrebat vreodată de CUI: invitaţia cerea doar o adresă de e-mail.
--
-- Aşa că s-a pus un cod inventat în căsuţă, `TEMP_` lipit de identificatorul
-- omului, doar ca să treacă de regulă. Comparaţie: un formular unde „CNP" e
-- obligatoriu, tu nu-l ştii, şi scrii `TEMP_1234` ca să te lase mai departe.
-- Ai trecut de formular şi ai stricat actul.
--
-- Ce ieşea: o firmă cu identitate falsă, care mergea mai departe tăcut —
-- factura noastră de abonament pleca cu `TEMP_…` la loc de CUI.
--
-- Owner, 13 aug 2026: „nu trebuie să mai avem acest sistem care inventează
-- temp. Pentru ce să inventezi TEMP? Nu înţeleg."
--
-- ## Reparaţia, nu cârpeala
--
-- Nu se pune un `if TEMP_ then …` în încă un loc. Se scoate MOTIVUL: invitaţia
-- cere CUI-ul şi denumirea, exact ca înregistrarea. Atunci n-are ce inventa
-- nimeni, niciodată.
--
--   1. `admin_invites` primeşte `cui` şi `denumire_firma`;
--   2. `accept_dealership_invitation` le foloseşte; dacă lipsesc, REFUZĂ
--      (PK001/PK003) în loc să inventeze;
--   3. un lacăt pe `dealerships.cui` face un cod inventat IMPOSIBIL de scris —
--      regula nu mai trăieşte din bunăvoinţa fiecărei funcţii;
--   4. lacătul de unicitate pe cifre nu mai are de ce să ocolească `TEMP_`;
--   5. gărzile împrăştiate prin funcţii ies, fiindcă n-au ce mai apăra.
--
-- ## Forma unui CUI, într-un singur loc
--
-- `(RO)?` + 2–10 cifre. DOUĂ, nu şase: firmele vechi au CUI scurt — ITAL BANC
-- SRL are 74504, cinci cifre, şi e o firmă reală, găsită în registru. Regula de
-- 6 cifre din formularul de configurare o refuza; se aliniază şi ea.
--
-- ## Măsurat înainte
--
--   7 firme, 0 coduri inventate, 0 invitaţii în aşteptare → totul intră curat.

-- ── 1. Invitaţia cere ce trebuie ─────────────────────────────────────────
alter table public.admin_invites
  add column if not exists cui            text,
  add column if not exists denumire_firma text;

comment on column public.admin_invites.cui is
  'CUI-ul firmei invitate. Fără el, firma nu se poate naşte la acceptare — şi nu se inventează niciun cod.';
comment on column public.admin_invites.denumire_firma is
  'Denumirea firmei invitate. Înlocuieşte substituentul „Companie nouă".';

-- ── 2. Acceptarea invitaţiei: foloseşte, nu inventează ───────────────────
create or replace function public.accept_dealership_invitation()
returns uuid
language plpgsql
security definer
set search_path to 'public'
as $function$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_invite public.admin_invites%ROWTYPE;
  v_dealership_id uuid;
  v_existing uuid;
  v_cui text;
  v_denumire text;
  v_trial_days integer;
  v_trial_code text;
  v_trial_plan_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Neautentificat.';
  END IF;

  -- Idempotent: user already has a tenant → mark any pending invite accepted, return it.
  SELECT dealership_id INTO v_existing FROM public.profiles WHERE id = v_uid;
  IF v_existing IS NOT NULL THEN
    UPDATE public.admin_invites
       SET status = 'accepted', accepted_at = now(), user_id = v_uid
     WHERE status = 'pending' AND (user_id = v_uid OR lower(email) = v_email);
    RETURN v_existing;
  END IF;

  -- This user's most recent pending, non-expired invite.
  SELECT * INTO v_invite
    FROM public.admin_invites
   WHERE status = 'pending'
     AND expires_at > now()
     AND (user_id = v_uid OR lower(email) = v_email)
   ORDER BY created_at DESC
   LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL; -- no invite → normal (non-invited) signup, handled elsewhere
  END IF;

  -- LEGACY branch: dealership already created at send time → just activate it.
  IF v_invite.dealership_id IS NOT NULL THEN
    UPDATE public.dealerships
       SET status = 'active', is_active = true
     WHERE id = v_invite.dealership_id AND status = 'pending';
    UPDATE public.profiles
       SET dealership_id = v_invite.dealership_id
     WHERE id = v_uid AND dealership_id IS NULL;
    UPDATE public.admin_invites
       SET status = 'accepted', accepted_at = now(), user_id = v_uid
     WHERE id = v_invite.id AND status = 'pending';
    RETURN v_invite.dealership_id;
  END IF;

  -- ── Identitatea firmei vine DIN INVITAŢIE. Nu se inventează. ──────────
  v_cui := nullif(upper(regexp_replace(coalesce(v_invite.cui, ''), '\s', '', 'g')), '');
  IF v_cui IS NULL THEN
    RAISE EXCEPTION 'Invitaţia nu are CUI-ul firmei. Cere-i administratorului o invitaţie nouă.'
      USING errcode = 'PK001';
  END IF;

  v_denumire := nullif(trim(coalesce(v_invite.denumire_firma, '')), '');
  IF v_denumire IS NULL THEN
    RAISE EXCEPTION 'Invitaţia nu are denumirea firmei. Cere-i administratorului o invitaţie nouă.'
      USING errcode = 'PK003';
  END IF;

  IF EXISTS (SELECT 1 FROM public.dealerships d
              WHERE public.cui_cifre(d.cui) = public.cui_cifre(v_cui)) THEN
    RAISE EXCEPTION 'CUI-ul % e deja înregistrat la noi.', v_cui
      USING errcode = 'PK002';
  END IF;

  INSERT INTO public.dealerships (company_name, email, cui, is_active, subscription_status)
  VALUES (v_denumire, coalesce(v_invite.email, v_email), v_cui, true, 'trial')
  RETURNING id INTO v_dealership_id;

  INSERT INTO public.profiles (id, dealership_id, email, full_name)
  VALUES (v_uid, v_dealership_id, coalesce(v_invite.email, v_email), '')
  ON CONFLICT (id) DO UPDATE SET dealership_id = v_dealership_id, email = EXCLUDED.email;

  -- user_roles is GLOBAL: columns are (id, user_id, role) — NO dealership_id —
  -- and there is NO unique(user_id, role) index, so ON CONFLICT can't be used.
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = v_uid AND role = 'owner'
  ) THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (v_uid, 'owner');
  END IF;

  INSERT INTO public.onboarding_progress (dealership_id)
  VALUES (v_dealership_id)
  ON CONFLICT DO NOTHING;

  v_trial_days := coalesce(v_invite.trial_days, 14);
  v_trial_code := coalesce(v_invite.trial_plan_code, v_invite.plan_code, 'basic');

  SELECT id INTO v_trial_plan_id
    FROM public.subscription_plans
   WHERE code::text = v_trial_code
   LIMIT 1;

  IF v_trial_plan_id IS NOT NULL THEN
    INSERT INTO public.subscriptions (
      dealership_id, plan_id, status,
      current_period_start, current_period_end, trial_ends_at, target_plan_code
    ) VALUES (
      v_dealership_id, v_trial_plan_id, 'trial',
      now(), now() + (v_trial_days || ' days')::interval,
      now() + (v_trial_days || ' days')::interval, v_invite.target_plan_code
    );
  END IF;

  UPDATE public.admin_invites
     SET status = 'accepted', accepted_at = now(), user_id = v_uid, dealership_id = v_dealership_id
   WHERE id = v_invite.id AND status = 'pending';

  RETURN v_dealership_id;
END;
$function$;

comment on function public.accept_dealership_invitation() is
  'Naşte firma unui dealer invitat, cu CUI-ul şi denumirea din invitaţie. Refuză (PK001/PK002/PK003) în loc să inventeze.';

-- ── 3. Lacătul care face codul inventat IMPOSIBIL ────────────────────────
alter table public.dealerships
  drop constraint if exists chk_cui_forma;
alter table public.dealerships
  add constraint chk_cui_forma
  check (cui ~ '^(RO)?[0-9]{2,10}$');

comment on constraint chk_cui_forma on public.dealerships is
  'Forma unui CUI: (RO)? + 2–10 cifre. Ţine afară codurile inventate de felul TEMP_… — regula nu mai depinde de bunăvoinţa fiecărei funcţii.';

-- ── 4. Unicitatea pe cifre n-are de ce să mai ocolească nimic ────────────
drop index if exists public.dealerships_cui_cifre_unic;
create unique index dealerships_cui_cifre_unic
  on public.dealerships (public.cui_cifre(cui));

comment on index public.dealerships_cui_cifre_unic is
  'Un dealership pe un CUI (decizie owner, 13 aug 2026). Fără excepţii: codurile provizorii nu mai există.';

-- ── 5. Gărzile împrăştiate ies: n-au ce mai apăra ────────────────────────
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

  /* Aici a stat o gardă împotriva codurilor `TEMP_…`. A ieşit pe 13 aug 2026,
     odată cu ele: `chk_cui_forma` nu mai lasă un asemenea cod să intre în
     bază, deci n-are ce ajunge pe fişa nimănui. */

  -- coalesce = copia se scrie, nu se şterge.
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
