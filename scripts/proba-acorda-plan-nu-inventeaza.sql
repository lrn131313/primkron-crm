-- Proba: „Dă-i acces" naşte firma cu CUI-ul OMULUI, sau nu o naşte deloc.
--
--     Se rulează prin MCP Supabase (`execute_sql`) sau din SQL editor.
--
-- ## Ce probează
--
-- `acorda_plan` e calea prin care staff-ul Primkron dă acces cuiva care n-a
-- plătit. Când omul n-are firmă, funcţia o naşte. Până pe 14 aug 2026 o năştea
-- cu un cod inventat — iar de pe 13 aug, poarta `chk_cui_forma` din bază nici
-- n-ar mai fi lăsat codul ăla să intre, deci ramura era RUPTĂ, nu doar urâtă.
--
-- Cele cinci lucruri verificate aici:
--
--   1. cu CUI şi denumire pe fişă → firma se naşte cu ELE, nu cu ceva inventat;
--   2. omul devine patron şi primeşte configurarea deschisă;
--   3. fără CUI            → refuz curat, cod PK001;
--   4. fără denumire       → refuz curat, cod PK003;
--   5. CUI luat de altcineva (scris ALTFEL: „RO231579" vs „231579")
--                          → refuz curat, cod PK002.
--
-- Al cincilea e miezul: un dealership pe un CUI, comparat pe CIFRE.
--
-- ## ⚠️ Se termină ÎNTOTDEAUNA cu o eroare. Aşa trebuie.
--
-- Eroarea finală („PROBA ACORDĂ PLAN: …") e felul în care baza dă TOTUL înapoi.
-- Raportul se citeşte din mesajul erorii. Un rând cu 🟥 e ceva stricat. Nimic
-- nu rămâne scris — nici firma de probă, nici modificările de pe fişa omului
-- împrumutat, nici abonamentul.

do $$
declare
  v_om     uuid;
  v_admin  uuid;
  v_rez    jsonb;
  v_d      uuid;
  v_cui    text; v_denumire text;
  v_patron boolean; v_config boolean;
  v_cod    text;
  v_raport text := '';

  -- Un CUI care nu e al nimănui, ca proba să nu se lovească de date reale.
  c_cui      constant text := '77000042';
  c_denumire constant text := 'PROBA ACORDĂ PLAN SRL';
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  select p.id into v_admin
    from public.profiles p
   where exists (select 1 from public.user_roles ur
                  where ur.user_id = p.id and ur.role = 'saas_admin')
   order by p.created_at limit 1;

  -- Un om care NU e staff — îl împrumutăm şi îl punem la loc prin rollback.
  select p.id into v_om
    from public.profiles p
   where not exists (select 1 from public.user_roles ur
                      where ur.user_id = p.id and ur.role = 'saas_admin')
   order by p.created_at limit 1;

  if v_admin is null or v_om is null then
    raise exception 'Proba are nevoie de un saas_admin ŞI de un om obişnuit. Găsit: admin=%, om=%',
      v_admin, v_om;
  end if;

  -- Îl facem lead: fără firmă, fără rol, dar cu identitatea scrisă pe fişă.
  delete from public.user_roles where user_id = v_om;
  update public.profiles
     set dealership_id = null, cui_firma = c_cui, denumire_firma = c_denumire
   where id = v_om;

  -- De aici încolo vorbim ca administratorul care apasă butonul.
  perform set_config('request.jwt.claims',
    json_build_object('role', 'authenticated', 'sub', v_admin::text)::text, true);

  -- ── 1–2. Cazul bun ──────────────────────────────────────────────────────
  v_rez := public.acorda_plan(v_om, 'basic', now() + interval '30 days', 'acordat');
  v_d := (v_rez->>'dealership_id')::uuid;

  select d.cui, d.company_name into v_cui, v_denumire
    from public.dealerships d where d.id = v_d;

  select exists (select 1 from public.user_roles ur
                  where ur.user_id = v_om and ur.role = 'owner') into v_patron;
  select exists (select 1 from public.onboarding_progress op
                  where op.dealership_id = v_d) into v_config;

  v_raport :=
       E'\n  firma s-a născut  -> ' || coalesce((v_rez->>'firma_creata_acum'), '∅')
    || case when v_rez->>'firma_creata_acum' = 'true' then ' ✅' else ' 🟥' end
    || E'\n  CUI-ul firmei     -> ' || coalesce(v_cui, '∅')
    || case when v_cui = c_cui then ' ✅ al OMULUI' else ' 🟥 INVENTAT' end
    || E'\n  denumirea         -> ' || coalesce(v_denumire, '∅')
    || case when v_denumire = c_denumire then ' ✅' else ' 🟥' end
    || E'\n  e patron          -> ' || v_patron::text
    || case when v_patron then ' ✅' else ' 🟥' end
    || E'\n  are configurare   -> ' || v_config::text
    || case when v_config then ' ✅' else ' 🟥' end;

  -- ── 3. Fără CUI → PK001 ─────────────────────────────────────────────────
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  update public.profiles set dealership_id = null, cui_firma = null where id = v_om;
  delete from public.user_roles where user_id = v_om and role = 'owner';
  perform set_config('request.jwt.claims',
    json_build_object('role', 'authenticated', 'sub', v_admin::text)::text, true);

  v_cod := null;
  begin
    perform public.acorda_plan(v_om, 'basic', now() + interval '30 days', 'acordat');
  exception when others then v_cod := sqlstate;
  end;
  v_raport := v_raport || E'\n  fără CUI          -> ' || coalesce(v_cod, 'A TRECUT')
    || case when v_cod = 'PK001' then ' ✅ refuzat' else ' 🟥' end;

  -- ── 4. Fără denumire → PK003 ────────────────────────────────────────────
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  update public.profiles set cui_firma = c_cui, denumire_firma = null where id = v_om;
  perform set_config('request.jwt.claims',
    json_build_object('role', 'authenticated', 'sub', v_admin::text)::text, true);

  v_cod := null;
  begin
    perform public.acorda_plan(v_om, 'basic', now() + interval '30 days', 'acordat');
  exception when others then v_cod := sqlstate;
  end;
  v_raport := v_raport || E'\n  fără denumire     -> ' || coalesce(v_cod, 'A TRECUT')
    || case when v_cod = 'PK003' then ' ✅ refuzat' else ' 🟥' end;

  -- ── 5. CUI luat, scris ALTFEL → PK002 ───────────────────────────────────
  -- Firma născută la pasul 1 e tot acolo, cu CUI-ul „77000042" — omul doar s-a
  -- desprins de ea la pasul 3. Acum cere acelaşi CUI, scris „RO77000042".
  -- Alte litere, aceleaşi CIFRE. Asta trebuie să vadă poarta.
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  update public.profiles
     set cui_firma = 'RO' || c_cui, denumire_firma = c_denumire where id = v_om;
  perform set_config('request.jwt.claims',
    json_build_object('role', 'authenticated', 'sub', v_admin::text)::text, true);

  v_cod := null;
  begin
    perform public.acorda_plan(v_om, 'basic', now() + interval '30 days', 'acordat');
  exception when others then v_cod := sqlstate;
  end;
  v_raport := v_raport || E'\n  CUI luat (RO+cifre)-> ' || coalesce(v_cod, 'A TRECUT')
    || case when v_cod = 'PK002' then ' ✅ refuzat' else ' 🟥' end;

  raise exception 'PROBA ACORDĂ PLAN:%', v_raport;
end $$;
