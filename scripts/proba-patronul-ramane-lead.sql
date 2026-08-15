-- Proba cap-coadă: patronul rămâne LEAD, cu CUI-ul şi firma lui, după ştergere.
--
--     Se rulează prin MCP Supabase (`execute_sql`) sau din SQL editor.
--
-- ## Ce probează
--
-- Regula ownerului (13 aug 2026): „la înregistrare şi fără abonament, şi după
-- expirare şi ştergere date, să avem contul patronului + CUI şi firma."
--
-- Drumul întreg, într-o singură bucată:
--
--   1. omul are CUI-ul şi firma pe FIŞA lui, scrise la înregistrare;
--   2. plăteşte → se naşte firma;
--   3. trec 90 de zile fără abonament → firma se şterge;
--   4. el rămâne: fişa trăieşte, CUI-ul şi firma sunt INTACTE, legătura cu
--      firma s-a rupt, rolul de patron s-a luat;
--   5. apare în lista de lead-uri din panou, marcat „fost dealer", cu CUI-ul
--      şi denumirea pe rând.
--
-- ## ⚠️ Se termină ÎNTOTDEAUNA cu o eroare. Aşa trebuie.
--
-- Eroarea finală („PROBA CAP-COADĂ: …") e felul în care baza dă TOTUL înapoi.
-- Raportul se citeşte din mesajul erorii. Dacă vezi un rând cu 🟥, ăla e ce s-a
-- stricat. Nimic nu rămâne scris — nici firma de probă, nici modificările de pe
-- fişa omului împrumutat.
--
-- ## De ce împrumută un om adevărat
--
-- `profiles.id` atârnă de `auth.users`, iar conturi de logare nu se fac din
-- SQL. Aşa că proba ia un patron care există, îl desface de firma lui pentru
-- câteva milisecunde, şi îl pune la loc dând tranzacţia înapoi.

do $$
declare
  v_patron uuid;
  v_admin  uuid;
  v_d uuid;
  v_rez jsonb;
  v_cui text; v_denumire text; v_firma_lui uuid;
  v_lead record;
  v_raport text := '';
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);

  -- Un patron care NU e din staff (staff-ul nu e lead niciodată).
  select p.id into v_patron
    from public.profiles p
   where exists (select 1 from public.user_roles ur where ur.user_id = p.id and ur.role = 'owner')
     and not exists (select 1 from public.user_roles ur where ur.user_id = p.id and ur.role = 'saas_admin')
   order by p.created_at
   limit 1;

  -- Cine se uită la lista de lead-uri (poarta cere `saas_admin`).
  select p.id into v_admin
    from public.profiles p
   where exists (select 1 from public.user_roles ur where ur.user_id = p.id and ur.role = 'saas_admin')
   order by p.created_at
   limit 1;

  if v_patron is null or v_admin is null then
    raise exception 'Proba are nevoie de un patron care nu e staff ŞI de un saas_admin. Găsit: patron=%, admin=%',
      v_patron, v_admin;
  end if;

  -- ── 1–2. Fişa lui, apoi firma care se naşte din ea ──────────────────────
  update public.profiles
     set dealership_id = null, cui_firma = 'RO231579', denumire_firma = 'ARTMEN DESFACERE SRL'
   where id = v_patron;
  delete from public.user_roles where user_id = v_patron and role = 'owner';

  v_d := public.provision_self_serve_dealership(v_patron, 'artmen@example.ro', 'gold', null, null, null);

  -- avertismentele, ca ştergerea să aibă ce şterge (şi ca să se vadă că nu se
  -- pierd dacă ceva blochează — vezi `sterge_datele_firmei`)
  insert into public.emailuri_inactivitate (dealership_id, ciclu_din, ziua, starea)
  values (v_d, current_date - 95, 83, 'trimis'), (v_d, current_date - 95, 89, 'trimis');

  -- ── 3. Ziua 90 ──────────────────────────────────────────────────────────
  v_rez := public.sterge_datele_firmei(v_d, false);

  -- urma, pe care în viaţa reală o scrie funcţia de margine după ştergere
  insert into public.stergeri_firme (dealership_id, cui, denumire, owner_user_id, owner_email,
                                     inactiv_din, zile, randuri, fisiere, conturi, arhiva,
                                     in_gol, izbutit, ramase)
  values (v_d, 'RO231579', 'ARTMEN DESFACERE SRL', v_patron, 'artmen@example.ro',
          current_date - 95, 90, '{}'::jsonb, 0, '[]'::jsonb, '{}'::jsonb, false, true, '{}'::jsonb);

  -- ── 4. Ce a rămas din om ────────────────────────────────────────────────
  select p.cui_firma, p.denumire_firma, p.dealership_id into v_cui, v_denumire, v_firma_lui
    from public.profiles p where p.id = v_patron;

  -- ── 5. Cum se vede din panoul de administrare ───────────────────────────
  perform set_config('request.jwt.claims',
    json_build_object('role', 'authenticated', 'sub', v_admin::text)::text, true);
  select * into v_lead from public.admin_leaduri_fara_plata() l where l.user_id = v_patron;

  v_raport :=
       E'\n  ştergerea         -> izbutit=' || (v_rez->>'izbutit')
    || case when v_rez->>'izbutit' = 'true' then ' ✅' else ' 🟥 ' || (v_rez->>'ramase') end
    || E'\n  legătura cu firma -> ' || coalesce(v_firma_lui::text, 'NULL')
    || case when v_firma_lui is null then ' ✅ desprins' else ' 🟥' end
    || E'\n  CUI-ul lui        -> ' || coalesce(v_cui, '∅')
    || case when v_cui = 'RO231579' then ' ✅ INTACT' else ' 🟥 PIERDUT' end
    || E'\n  firma lui         -> ' || coalesce(v_denumire, '∅')
    || case when v_denumire = 'ARTMEN DESFACERE SRL' then ' ✅ INTACTĂ' else ' 🟥 PIERDUTĂ' end
    || E'\n  apare la lead-uri -> ' || case when v_lead.user_id is not null then 'da ✅' else 'NU 🟥' end
    || E'\n  fel               -> ' || coalesce(v_lead.fel, '∅')
    || case when v_lead.fel = 'fost dealer' then ' ✅' else ' 🟥' end
    || E'\n  CUI pe rând       -> ' || coalesce(v_lead.cui, '∅')
    || case when v_lead.cui = 'RO231579' then ' ✅' else ' 🟥' end
    || E'\n  firma pe rând     -> ' || coalesce(v_lead.firma, '∅')
    || case when v_lead.firma = 'ARTMEN DESFACERE SRL' then ' ✅' else ' 🟥' end
    || E'\n  dealer până la    -> ' || coalesce(v_lead.dealer_pana_la::text, '∅')
    || case when v_lead.dealer_pana_la is not null then ' ✅' else ' 🟥' end;

  raise exception 'PROBA CAP-COADĂ:%', v_raport;
end $$;
