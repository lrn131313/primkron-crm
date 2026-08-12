-- Două lucruri mici, pe aceeaşi funcţie.
--
-- 1. Vorbea stâlcit. Textele „codul unic de inregistrare", „numarul din
--    registrul comertului", „sediul social (adresa si orasul)" ajung ÎN
--    MESAJUL pe care îl citeşte omul când apasă butonul. Fără diacritice arată
--    a eroare de programator, nu a îndrumare. Acum sunt scrise româneşte, cu
--    virgulă dedesubt (ș U+0219 / ț U+021B), forma folosită de restul aplicaţiei.
--
-- 2. Răspundea străinilor. MĂSURAT: rolul `authenticated`, fără niciun jeton,
--    cu id-ul firmei scris de mână →  ["capitalul social"]. Adică orice agent
--    logat de la orice dealer putea întreba „ce-i lipseşte din fişă firmei X?"
--    şi primea răspuns, fiindcă funcţia citeşte cu drepturile proprietarului
--    (SECURITY DEFINER) şi trece pe lângă lacătele de rând.
--
--    E puţin — doar CARE rubrici sunt goale — dar e exact clasa pe care o
--    ţinem închisă: o funcţie de întreţinere nu are ce căuta la îndemâna
--    oricui. Comparaţie: uşa de la magazie nu se lasă descuiată doar fiindcă
--    înăuntru sunt numai mături.
--
--    Nimeni din interfaţă n-o cheamă (căutat: 0 rezultate). Singurul apelant e
--    `admin_genereaza_factura_abonament`, care rulează tot cu drepturile
--    proprietarului — deci lacătul nu-l atinge.
--
-- Probat, peste HTTP, cu sesiune reală de saas_admin:
--   ✅ butonul „Generează factura" → 400 „…art. 74 pe factură: capitalul social."
--      (ajutorul închis e chemat din interior şi merge)
--   🟥 acelaşi om, chemând DIRECT ajutorul → 403 / 42501 permission denied
--   ✅ cu `reg_commerce` gol (tranzacţie dată înapoi) →
--      ["numărul din registrul comerțului"] — cu diacritice
--   ✅ drepturile rămase: postgres, service_role. Atât.

create or replace function public.antetul_legal_lipsa(p_dealership_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select array_remove(array[
    case when coalesce(trim(d.company_name), '') = ''
         then 'denumirea firmei' end,
    case when coalesce(trim(d.cui), '') = '' or d.cui like 'TEMP\_%'
         then 'codul unic de înregistrare (CUI)' end,
    case when coalesce(trim(d.reg_commerce), '') = ''
         then 'numărul din registrul comerțului' end,
    case when coalesce(trim(d.address), '') = '' or coalesce(trim(d.city), '') = ''
         then 'sediul social (adresa și orașul)' end,
    case when d.capital_social is null or d.capital_social <= 0
         then 'capitalul social' end
  ], null)
  from public.dealerships d
  where d.id = p_dealership_id;
$$;

comment on function public.antetul_legal_lipsa(uuid) is
  'Ce elemente cerute de L31/1990 art. 74 lipsesc din fişa firmei. Listă goală = antet complet. Doar pentru uz intern — vezi REVOKE de mai jos.';

revoke all on function public.antetul_legal_lipsa(uuid) from public;
revoke all on function public.antetul_legal_lipsa(uuid) from anon;
revoke all on function public.antetul_legal_lipsa(uuid) from authenticated;
