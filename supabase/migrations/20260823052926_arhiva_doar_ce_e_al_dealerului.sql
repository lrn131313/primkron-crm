-- Arhiva dealerului se restrânge la ce e al LUI, nu la tot ce ştie baza.
--
-- Owner, 23 aug 2026: „nu vreau sa intre agentii si realizari, serii performanta
-- etc. nici partea de firma. vreau sa intre in arhiva doar: clienti, lead uri,
-- test drive, vanzari, facturi, documente, stoc, service."
-- Plus, întrebat: sarcinile INTRĂ (sunt munca lui cu clientul) şi şabloanele de
-- documente INTRĂ (le-a făcut el).
--
-- 🟥 DE CE O FUNCŢIE NOUĂ, ŞI NU UN FILTRU ÎN `ce_date_are_firma`
--
-- Aceeaşi funcţie e chemată de TREI locuri, iar unul e ŞTERGEREA la 90 de zile
-- (`sterge_datele_firmei`) şi altul e „are ceva de pierdut?"
-- (`firma_are_ceva_de_pierdut`). Dacă filtram acolo, cele 21 de mese scoase din
-- arhivă n-ar mai fi fost nici ŞTERSE — ar fi rămas pe veci în bază, exact
-- invers decât cere regula de păstrare. Deci: arhiva primeşte o poartă a ei,
-- ştergerea rămâne neatinsă.
--
-- 🟥 DE CE FIECARE MASĂ E TRECUTĂ EXPLICIT, ŞI ÎN „DA", ŞI ÎN „NU"
--
-- O simplă listă de „ce intră" e o listă scrisă de mână: modulul de mâine n-ar
-- fi pe ea şi ar dispărea în tăcere la ziua 90. Aici o masă necunoscută
-- întoarce NULL — nu intră în arhivă (partea prudentă), dar
-- `mese_neclasificate_pentru_arhiva()` o strigă, iar
-- `scripts/verifica-catalogul-arhivei.py` cade. Comparaţie: nu o listă de
-- invitaţi, ci un catalog în care fiecare nume trebuie bifat „da" sau „nu";
-- un nume nebifat sună alarma în loc să treacă neobservat.

create or replace function public._masa_intra_in_arhiva(p_masa text)
returns boolean
language sql
immutable
parallel safe
set search_path to ''
as $function$
  select case
    when p_masa in (
      -- stoc
      'cars', 'car_documents', 'car_images', 'car_notes', 'car_price_history',
      'car_reservations', 'car_shares', 'comparison_shares',
      -- clienţi ŞI lead-uri (lead-ul nu are masă proprie: e un rând din
      -- `customers` cu `lead_status`/`lead_source`)
      'customers', 'customer_documents', 'customer_notes', 'communication_logs',
      -- pipeline-ul lead-urilor
      'sales_pipeline', 'deal_notes',
      -- test drive
      'test_drives', 'test_drive_notes',
      -- vânzări
      'sales', 'sale_documents', 'sale_notes', 'sale_payments',
      'sale_status_transitions',
      -- facturi (seriile şi numerele date intră: ele sunt dovada şirului legal)
      'invoices', 'invoice_lines', 'invoice_notes', 'invoice_series',
      'received_invoices', 'numerele_date', 'document_series', 'document_types',
      'intrastat_reports',
      -- documente
      'contracts', 'contract_attachments', 'contract_clauses', 'contract_notes',
      'contract_party_snapshots',
      -- service
      'service_orders', 'service_items', 'service_notes', 'service_parts',
      'service_photos', 'service_documents',
      -- sarcini
      'tasks', 'task_assignees', 'task_attachments', 'task_history',
      'task_notes', 'task_templates',
      -- şabloanele de documente pe care le-a făcut el
      'dealership_document_templates', 'dealership_template_uploads'
    ) then true
    when p_masa in (
      -- cifre interne de performanţă
      'agent_achievements', 'agent_streaks', 'agent_targets',
      -- partea de firmă. 🟥 `dealership_spv_credentials` ţine `spv_token`,
      -- `anaf_client_secret` şi `anaf_refresh_token` — chei vii. Până azi
      -- plecau într-un ZIP pe care omul îl descarcă şi-l poate trimite mai
      -- departe. Nu s-a scurs nimic (toate cele 7 rânduri au secretele goale,
      -- ANAF încă nu e pornit), dar aici se închide uşa.
      'dealership_settings', 'dealership_features', 'dealership_spv_credentials',
      'onboarding_progress',
      -- conturi şi vorbă internă
      'profiles', 'team_channels', 'team_channel_members', 'team_messages',
      'team_message_mentions',
      -- abonamentul lui la NOI, plus schelăria din jurul plecării
      'subscriptions', 'esecuri_facturare_abonament', 'emailuri_inactivitate',
      'arhive_dealeri', 'stergeri_firme',
      -- jurnale, anunţuri, suport
      'activity_log', 'notifications', 'support_tickets',
      'inchideri_alerte_documente'
    ) then false
    else null
  end;
$function$;

comment on function public._masa_intra_in_arhiva(text) is
  'true = intră în arhiva dealerului · false = nu intră · NULL = nimeni n-a hotărât încă (o strigă mese_neclasificate_pentru_arhiva).';

-- Poarta arhivei. Ştergerea NU trece pe aici: ea foloseşte tot
-- `ce_date_are_firma`, adică şterge inclusiv ce nu s-a arhivat.
create or replace function public.ce_date_intra_in_arhiva(p_dealership_id uuid)
returns table(masa text, randuri bigint, legatura text)
language sql
stable
security definer
set search_path to ''
as $function$
  select f.masa, f.randuri, f.legatura
  from public.ce_date_are_firma(p_dealership_id) f
  where public._masa_intra_in_arhiva(f.masa) is true;
$function$;

-- Fişierele: se iau pe găleţi, nu pe mese.
--
-- `team-attachments` iese, fiindcă mesajele de echipă ies. `dealership_assets`
-- şi `dealership_signatures` RĂMÂN, deşi sună a „partea de firmă": sigla şi
-- semnătura se lipesc în facturile şi contractele tipăribile din arhivă. Fără
-- ele ar ieşi hârtii goale — adică fix documentele pentru care „CITESTE-MA.txt"
-- invocă Legea 82/1991 art. 25.
create or replace function public.ce_fisiere_intra_in_arhiva(p_dealership_id uuid)
returns table(depozit text, cale text, marime bigint)
language sql
stable
security definer
set search_path to ''
as $function$
  select f.depozit, f.cale, f.marime
  from public.ce_fisiere_are_firma(p_dealership_id) f
  where f.depozit <> 'team-attachments';
$function$;

-- Santinela: ce masă legată de o firmă n-a fost hotărâtă nici „da", nici „nu".
create or replace function public.mese_neclasificate_pentru_arhiva()
returns table(masa text)
language sql
stable
security definer
set search_path to ''
as $function$
  select c.relname::text
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relkind = 'r'
    and public._unde_e_firma(c.relname::text) is not null
    and public._masa_intra_in_arhiva(c.relname::text) is null
  order by 1;
$function$;

-- Regula casei: cine expune intern primeşte EXECUTE doar de la service_role.
-- Santinela pentru `anon` închide doar `anon`; `authenticated` îl are implicit.
revoke all on function public._masa_intra_in_arhiva(text) from public, anon, authenticated;
revoke all on function public.ce_date_intra_in_arhiva(uuid) from public, anon, authenticated;
revoke all on function public.ce_fisiere_intra_in_arhiva(uuid) from public, anon, authenticated;
revoke all on function public.mese_neclasificate_pentru_arhiva() from public, anon, authenticated;

-- ── CSV-ul nu mai cară gunoiul maşinii ─────────────────────────────────────
--
-- Owner, 23 aug 2026: „nu printam si id-uri si chestii in arhiva, corect?"
--
-- ID-urile RĂMÂN, şi e intenţionat: `car_images.car_id` e singurul fir care
-- spune care poză e a cărei maşini. Fără el arhiva devine un teanc de foi care
-- nu se mai leagă între ele, imposibil de dus într-un alt program.
--
-- Ce se scoate sunt coloanele pe care le citeşte DOAR maşina de căutat:
-- `search_vector` (iese în CSV ca „'bmw':1A 'seria':2B", adică zgomot curat) şi
-- perechile `*_search` (numele fără diacritice, ţinut ca să meargă căutarea).
-- Măsurat: 7 coloane, pe `cars` şi `customers`.
--
-- 🟥 Regulă, nu listă: se sar coloanele de tip `tsvector` şi cele care se
-- termină în `_search`. Aşa o coloană de căutare adăugată mâine iese singură,
-- fără să-şi amintească nimeni de fişierul ăsta.
create or replace function public.randurile_firmei(
  p_masa text, p_dealership_id uuid, p_de_la integer default 0, p_cate integer default 500)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'pg_catalog', 'pg_temp'
as $function$
declare
  v_unde     text;
  v_coloane  text;
  v_out      jsonb;
begin
  v_unde := public._unde_e_firma(p_masa);
  if v_unde is null then
    raise exception 'Masa „%" nu apartine niciunei firme.', p_masa;
  end if;
  if p_cate < 1 or p_cate > 5000 then
    raise exception 'Se cer intre 1 si 5000 de randuri deodata.';
  end if;

  select string_agg(format('t.%I', a.attname), ', ' order by a.attnum)
    into v_coloane
  from pg_catalog.pg_attribute a
  join pg_catalog.pg_class c on c.oid = a.attrelid
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname = p_masa
    and a.attnum > 0
    and not a.attisdropped
    and format_type(a.atttypid, a.atttypmod) <> 'tsvector'
    and right(a.attname::text, 7) <> '_search';

  if v_coloane is null then
    raise exception 'Masa „%" n-are nicio coloana de scos.', p_masa;
  end if;

  execute format(
    'select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from ('
    || 'select %s from public.%I t where %s order by 1 offset $2 limit $3) x',
    v_coloane, p_masa, v_unde)
    into v_out using p_dealership_id, p_de_la, p_cate;

  return v_out;
end;
$function$;

revoke all on function public.randurile_firmei(text, uuid, integer, integer) from public, anon, authenticated;
