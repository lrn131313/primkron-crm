-- Probă: ştergerea unei firme la 90 de zile chiar merge, până la capăt.
--
--   Rulează cu `mcp__supabase__execute_sql` (sau prin API-ul de administrare).
--   Nu scrie NIMIC: totul e într-o tranzacţie dată înapoi de un `raise`.
--
-- ## De ce există proba asta
--
-- 🟥 Măsurat 22 aug 2026: din 6 firme, DOUĂ nu se puteau şterge deloc, şi
-- niciuna dintre erori n-avea legătură cu ştergerea:
--
--   Test Dealership SRL → 42501 „Factura PKR-2026-0002 are deja număr fiscal.
--                          Liniile unui act emis nu se mai modifică."
--   (a doua firmă)      → 23505 „duplicate key … idx_tasks_dedup_pending"
--
-- Amândouă vin de la reguli BUNE, puse pe alt drum:
--   1. `_invoice_lines_block_after_send` nu ştia de semnalul „pleacă toată
--      firma" — părintele (factura) îl ştia, copilul (liniile) nu;
--   2. `tasks.related_customer_id` era `SET NULL`, deci golirea rubricii făcea
--      două sarcini identice pentru indexul de dedublare.
--
-- Niciunul dintre cele două coduri (`42501`, `23505`) nu e prins de
-- `sterge_datele_firmei`, care prinde doar `foreign_key_violation` şi
-- `restrict_violation`. Deci nu erau nici măcar înghiţite: ieşeau brut la
-- ceasul de noapte, iar firma rămânea nestearsă. Fără nicio alarmă.
--
-- Comparaţie: ai anunţat toată clădirea că se demolează, dar paznicul de la
-- subsol n-a primit vestea şi nu lasă pe nimeni să scoată nimic.
--
-- ## Ce trebuie să vezi
--
--   pentru FIECARE firmă: `izbutit=true` şi `ramase={}`
--
-- 🟥 Un singur `izbutit=false` (sau orice eroare care iese din bloc) înseamnă
-- că obligaţia legală de ştergere la 90 de zile NU se poate îndeplini.
--
-- ⚠️ Se rulează DUPĂ orice regulă nouă pusă pe un `BEFORE DELETE` sau pe o
-- cheie străină. Regula poate fi corectă şi tot să rupă drumul ăsta.

do $$
declare
  r      record;
  v_rez  jsonb;
  v_out  text := '';
  v_toate boolean := true;
begin
  perform set_config('request.jwt.claims',
    json_build_object('role', 'service_role')::text, true);

  for r in
    select id, company_name from public.dealerships
     where not is_platform order by company_name
  loop
    v_rez := public.sterge_datele_firmei(r.id, false);
    if not (v_rez->>'izbutit')::boolean then
      v_toate := false;
    end if;
    v_out := v_out || format(E'\n  %s %-24s izbutit=%s · paşi=%s · rânduri=%s · ramase=%s',
      case when (v_rez->>'izbutit')::boolean then '✅' else '🟥' end,
      r.company_name, v_rez->>'izbutit', v_rez->>'pasi',
      v_rez->>'total', v_rez->>'ramase');
  end loop;

  raise exception E'PROBA (anulată) — ştergerea la 90 de zile%\n  TOATE au izbutit: %',
    v_out, v_toate;
end $$;
