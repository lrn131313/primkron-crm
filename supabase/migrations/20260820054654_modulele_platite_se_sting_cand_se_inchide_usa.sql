-- Modulele plătite rămâneau deschise după ce se închidea uşa.
--
-- # Ce se vedea
--
-- Probat pe bază, în tranzacţie ANULATĂ (20 aug 2026), pe „Test Dealership SRL":
-- i-am mutat sfârşitul perioadei plătite cu o zi în urmă, fără să-i schimb
-- starea — exact ce se întâmplă în fiecare lună între clipa expirării şi
-- momentul în care Stripe ne spune ceva.
--
--   cât e plătit          : RLS=DA   uşa CRM-ului=DA
--   perioada s-a încheiat : RLS=DA   uşa CRM-ului=NU     ← nepotrivire
--
-- Adică: interfaţa îi spune omului „expirat" şi nu-l lasă înăuntru, dar cine
-- cheamă baza direct (aplicaţia are cheia publică în pagină, deci oricine cu
-- sesiunea lui) primeşte în continuare datele. `dealership_has_feature` e
-- folosită de **102 politici RLS**.
--
-- # De ce
--
-- Funcţia se uita doar la CUVÂNTUL stării:
--
--     s.status IN ('trial','active','grace','suspended')
--
-- Fără niciun ceas. Şi cu o valoare care nici nu poate exista în masă —
-- `subscriptions_status_check` acceptă exact `trial, active, suspended,
-- cancelled, expired`. Deci un sfert din listă căuta în gol, iar restul spunea
-- „da" pentru o perioadă încheiată acum un an.
--
-- A doua parte e clasa [[feedback_filtru_pe_valoare_inexistenta]]; prima e
-- [[feedback_trei_ceasuri_pe_acelasi_drum]] — aceeaşi întrebare pusă în locuri
-- diferite, cu răspunsuri diferite.
--
-- # Ce se schimbă
--
-- Ramura planului pune ACUM aceeaşi întrebare ca poarta CRM-ului:
-- `public.abonamentul_da_acces(status, current_period_end)`. Un singur ceas.
--
-- # Ce NU se schimbă, ANUME: excepţia scrisă pe firmă
--
-- `dealership_features` bate în continuare tot, fără ceas. Nu din lene —
-- măsurat: **toate cele 3 excepţii din bază sunt ale PRIMKRON însuşi**, care
-- n-are abonament (nu-şi vinde sieşi). Dacă ceasul s-ar aplica şi acolo,
-- PRIMKRON ar rămâne fără `module.invoices`, adică fără dreptul de a emite
-- chiar facturile de abonament. Excepţia răspunde la „CARE module", nu la „are
-- voie oricând"; cine vrea să facă un cadou unui dealer îi prelungeşte
-- abonamentul (există `motiv = 'acordat'` fix pentru asta).
--
-- # Verificat că nu încuie pe nimeni
--
-- Cele 7 firme vii au EXACT aceleaşi module ca înainte de schimbare (măsurat
-- rând cu rând, pe `module.invoices`, `module.test_drive`, `module.documents`),
-- fiindcă niciuna n-are azi perioada încheiată. Cea mai apropiată e „Gold Test
-- SRL", pe 21 august — mâine.

create or replace function public.dealership_has_feature(p_dealership_id uuid, p_feature_code text)
returns boolean
language plpgsql
stable
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_override boolean;
  v_features jsonb;
begin
  if p_dealership_id is null or p_feature_code is null then
    return false;
  end if;

  /* Excepţia scrisă pe firmă bate tot — ANUME. E singurul fel în care PRIMKRON
     însuşi are module: platforma n-are abonament, iar cele trei rânduri din
     `dealership_features` sunt exact ale ei. */
  select enabled into v_override
    from public.dealership_features
   where dealership_id = p_dealership_id
     and feature_code = p_feature_code
   limit 1;
  if v_override is not null then
    return v_override;
  end if;

  /* 🟥 Aici se întreba doar CUVÂNTUL stării, fără niciun ceas — şi una din cele
     patru valori cerute (`grace`) nici nu poate exista în masă. Acum e aceeaşi
     întrebare pe care o pune poarta CRM-ului. */
  select sp.features into v_features
    from public.subscriptions s
    join public.subscription_plans sp on sp.id = s.plan_id
   where s.dealership_id = p_dealership_id
     and public.abonamentul_da_acces(s.status, s.current_period_end)
   order by s.created_at desc
   limit 1;

  if v_features is null then
    return false;
  end if;

  return v_features ? p_feature_code;
end
$function$;
