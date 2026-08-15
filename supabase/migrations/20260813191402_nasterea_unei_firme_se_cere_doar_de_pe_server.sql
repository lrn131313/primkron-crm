-- Naşterea unei firme se cere doar de pe server.
--
-- ## Ce era deschis
--
-- `provision_self_serve_dealership` — funcţia care naşte un dealer — avea
-- EXECUTE pentru `authenticated` şi NICIO verificare de apelant înăuntru.
-- Măsurat 13 aug 2026:
--
--     proacl: postgres=X/postgres | authenticated=X/postgres | service_role=X/postgres
--     în corp: zero `auth.uid()`, zero `auth.role()`, zero `current_user`
--
-- E `SECURITY DEFINER`, deţinută de `postgres`, şi primeşte `p_user_id` şi
-- `p_cui` ca ARGUMENTE. Deci orice om logat — inclusiv un agent al oricărui
-- dealer — putea să o cheme cu ce voia.
--
-- ## Ce se putea face
--
-- Abonament NU dă (verificat: nu scrie în `subscriptions`), deci nimeni nu-şi
-- lua acces plătit pe gratis. Dar:
--
--   · **Rezervarea unui CUI.** `dealerships.cui` e UNIC. Cine cheamă funcţia cu
--     CUI-ul unei firme reale îl blochează: dealerul adevărat nu se mai poate
--     înregistra niciodată cu el.
--   · **Lipirea unei firme de contul altuia.** `p_user_id` e ales de apelant.
--     Oricui n-are încă firmă i se putea lipi una, cu denumire şi CUI la alegere,
--     şi rolul de patron pe deasupra — fără ca el să ceară ceva. Iar după ce
--     configurarea se termină, poarta identităţii îngheaţă exact ce s-a pus.
--   · **Rânduri la nesfârşit**, fiecare cu cele 6 mese-copil ale ei.
--
-- Comparaţie: cheia de la casa de marcat atârna în uşă, iar pe ea scria
-- „numai pentru personal".
--
-- ## Reparaţia
--
-- Dreptul iese. Funcţia se cheamă din DOUĂ locuri, amândouă pe site şi amândouă
-- cu cheia de server (`web/src/lib/provisioning.ts:141`, prin `getSupabaseAdmin`):
-- pagina de după plată şi ascultătorul Stripe. Verificat prin căutare în ambele
-- depozite şi în funcţiile de margine — niciun apelant `authenticated`.
--
-- Comentariul din `provisioning.ts:73-77` o descria deja drept „service-role
-- only". Acum chiar e.
--
-- `accept_dealership_invitation` RĂMÂNE cu `authenticated`, şi e corect: ea
-- citeşte `auth.uid()` şi nu poate lucra decât pentru cel care o cheamă.
--
-- ⚠️ Al doilea lacăt — o verificare de apelant ÎN corpul funcţiei, ca la
-- `sterge_datele_firmei` — vine odată cu rescrierea ei de la treaba 5, când
-- oricum se schimbă corpul. Dreptul se ia ACUM fiindcă e uşa deschisă, iar
-- rescrierea poate aştepta.
--
-- ## Verificat după aplicare
--
--   provision_self_serve_dealership : authenticated=false anon=false service_role=true
--   acorda_plan                     : authenticated=false anon=false service_role=true
--   sync_subscription_from_site     : authenticated=false anon=false service_role=true
--   accept_dealership_invitation    : authenticated=TRUE  anon=false service_role=true  (corect)

revoke execute on function
  public.provision_self_serve_dealership(uuid, text, text, text, text, jsonb)
  from authenticated;
revoke execute on function
  public.provision_self_serve_dealership(uuid, text, text, text, text, jsonb)
  from anon;
revoke execute on function
  public.provision_self_serve_dealership(uuid, text, text, text, text, jsonb)
  from public;
