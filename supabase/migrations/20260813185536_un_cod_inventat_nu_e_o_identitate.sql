-- Un cod inventat nu e o identitate, deci nu se scrie peste una adevărată.
--
-- ## Gaura, găsită înainte să apuce să facă rău
--
-- De pe 13 aug 2026, omul îşi scrie CUI-ul la ÎNREGISTRARE şi el ajunge pe fişa
-- lui. Bun. Dar când plăteşte, `provision_self_serve_dealership` naşte firma —
-- şi dacă CUI-ul lui se ciocneşte cu al unei firme existente, îl aruncă în
-- tăcere şi pune în loc `TEMP_` lipit de identificatorul lui.
--
-- Uşa 2 (`user_roles` → patron nou) ar fi copiat apoi codul ăla inventat PESTE
-- CUI-ul lui adevărat de pe fişă. Adică exact datele pe care copia e pusă să le
-- apere ar fi fost distruse, tăcut, chiar de mecanismul care le păzeşte.
--
-- Comparaţie: ai scris pe cutia poştală numele omului, iar apoi cineva l-a
-- înlocuit cu numărul de bon de la garderobă.
--
-- ## Regula
--
-- `TEMP_…` nu e un CUI. E o cârpă pusă când nu ştim care e adevăratul. Deci se
-- poartă exact ca un gol: nu se copiază nicăieri, şi nu şterge nimic.
--
-- Cârpa însăşi dispare la treaba 5 din lista ownerului, când toate cele trei uşi
-- vor boteza firma cu CUI-ul real. Până atunci, garda asta ţine datele omului
-- întregi — şi rămâne folositoare şi după, fiindcă spune un adevăr care nu
-- depinde de cine naşte firma.
--
-- ## Probat, în tranzacţie dată înapoi
--
--   ✅ după înregistrare, fişa are CUI-ul lui real
--   🟥 control negativ: firma se naşte cu cod inventat → CUI-ul lui REZISTĂ
--   ✅ configurarea pune CUI-ul adevărat pe firmă → copia rămâne corectă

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

  -- Un cod provizoriu nu e o identitate: se poartă ca un gol.
  if v_cui like 'TEMP\_%' then
    v_cui := null;
  end if;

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

comment on function public._identitatea_firmei_pe_fisa(uuid) is
  'Copiază CUI-ul şi denumirea firmei pe fişele patronilor ei. Nu goleşte niciodată o copie existentă, şi nu scrie coduri provizorii (`TEMP_…`) peste un CUI adevărat.';
