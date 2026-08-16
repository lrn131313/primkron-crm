-- Proba pentru declanșatorul `trg_numarul_fiscal_nu_dispare`.
--
-- Se rulează cu `mcp__supabase__execute_sql` sau prin Management API. Tot ce
-- atinge se dă înapoi: ultimul `raise exception` E felul în care se citește
-- raportul ȘI felul în care baza rămâne neatinsă.
--
-- Ce se cere:
--   1. o factură cu număr din seria fiscală NU se mai poate șterge, nici direct
--   2. nici prin RPC-ul aplicației
--   3. fereastra de confirmare o anunță, cu motiv scris pe înțelesul omului
--   4. o factură trimisă la ANAF, fără serie, e la fel de blocată
--   5. o ciornă/proformă fără număr SE ȘTERGE — paza nu blochează peste măsură
--   6. ștergerea întregii firme (ziua 90) trece de paznic
--   7. control negativ: cu semnalul stins, paznicul se aprinde la loc

do $$
declare
  r         text := E'\n';
  v_id      uuid;
  v_deal    uuid;
  v_prof    uuid;
  v_err     text;
  v_stare   text;
  v_rez     jsonb;
  v_izbanda int := 0;
  v_caderi  int := 0;
begin
  select id, dealership_id into v_id, v_deal
  from public.invoices where invoice_number = 'PKR-2026-0002';
  if v_id is null then raise exception 'PROBA IMPOSIBILA: nu gasesc PKR-2026-0002'; end if;
  select id into v_prof from public.profiles where dealership_id = v_deal limit 1;

  ---------------------------------------------------------------- 1
  begin
    delete from public.invoices where id = v_id;
    v_caderi := v_caderi + 1;
    r := r || '❌ 1. DELETE direct pe PKR-2026-0002 A MERS (nu trebuia)' || E'\n';
  exception when check_violation then
    get stacked diagnostics v_err = message_text;
    v_izbanda := v_izbanda + 1;
    r := r || '✅ 1. DELETE direct oprit: ' || v_err || E'\n';
  end;

  ---------------------------------------------------------------- 2 + 3
  perform set_config('request.jwt.claims',
    json_build_object('sub', v_prof, 'role', 'authenticated')::text, true);

  begin
    perform public.delete_invoice_cascade(v_id);
    v_caderi := v_caderi + 1;
    r := r || '❌ 2. delete_invoice_cascade A MERS (nu trebuia)' || E'\n';
  exception when others then
    get stacked diagnostics v_err = message_text;
    v_izbanda := v_izbanda + 1;
    r := r || '✅ 2. delete_invoice_cascade oprit: ' || v_err || E'\n';
  end;

  select public.get_invoice_delete_blockers(v_id) ->> 0 into v_stare;
  if v_stare is null then
    v_caderi := v_caderi + 1;
    r := r || '❌ 3. fereastra NU anunta blocajul (lista goala)' || E'\n';
  else
    v_izbanda := v_izbanda + 1;
    r := r || '✅ 3. fereastra anunta: ' ||
         (public.get_invoice_delete_blockers(v_id) -> 0 ->> 'label') || E'\n';
    r := r || '      motiv: ' ||
         left(public.get_invoice_delete_blockers(v_id) -> 0 ->> 'hint', 90) || '…' || E'\n';
  end if;

  ---------------------------------------------------------------- 4
  perform set_config('request.jwt.claims', '', true);
  select id into v_id from public.invoices
   where series_id is null and anaf_status in ('sent', 'accepted') limit 1;
  if v_id is null then
    r := r || '⚪ 4. sarita — nicio factura trimisa la ANAF fara serie' || E'\n';
  else
    begin
      delete from public.invoices where id = v_id;
      v_caderi := v_caderi + 1;
      r := r || '❌ 4. factura trimisa la ANAF s-a sters (nu trebuia)' || E'\n';
    exception when check_violation then
      get stacked diagnostics v_err = message_text;
      v_izbanda := v_izbanda + 1;
      r := r || '✅ 4. factura ANAF oprita: ' || v_err || E'\n';
    end;
  end if;

  ---------------------------------------------------------------- 5
  select id into v_id from public.invoices
   where series_id is null and coalesce(anaf_status, '') not in ('sent', 'accepted') limit 1;
  if v_id is null then
    r := r || '⚪ 5. sarita — nicio ciorna fara numar' || E'\n';
  else
    begin
      delete from public.invoices where id = v_id;
      v_izbanda := v_izbanda + 1;
      r := r || '✅ 5. ciorna fara numar din serie S-A STERS (paza nu blocheaza peste masura)' || E'\n';
    exception when others then
      get stacked diagnostics v_err = message_text;
      v_caderi := v_caderi + 1;
      r := r || '❌ 5. ciorna a fost oprita degeaba: ' || v_err || E'\n';
    end;
  end if;

  ---------------------------------------------------------------- 6 (control negativ)
  -- Semnalul aprins din greșeală ar deschide poarta tuturor. Îl aprind și-l sting
  -- ca să văd că paznicul chiar atârnă de el, nu doar pare că atârnă.
  perform set_config('primkron.pleaca_toata_firma', 'da', true);
  select id into v_id from public.invoices where series_id is not null limit 1;
  begin
    delete from public.invoices where id = v_id;
    r := r || '   6a. cu semnalul APRINS factura numerotata s-a sters (asa trebuie)' || E'\n';
  exception when others then
    get stacked diagnostics v_err = message_text;
    v_caderi := v_caderi + 1;
    r := r || '❌ 6a. cu semnalul aprins tot n-a mers: ' || v_err || E'\n';
  end;
  perform set_config('primkron.pleaca_toata_firma', '', true);
  select id into v_id from public.invoices where series_id is not null limit 1;
  if v_id is null then
    v_caderi := v_caderi + 1;
    r := r || '❌ 6b. CONTROL NEGATIV imposibil — n-a mai ramas nicio factura cu numar' || E'\n';
  else
    begin
      delete from public.invoices where id = v_id;
      v_caderi := v_caderi + 1;
      r := r || '❌ 6b. CONTROL NEGATIV: cu semnalul STINS tot s-a sters' || E'\n';
    exception when check_violation then
      v_izbanda := v_izbanda + 1;
      r := r || '✅ 6b. control negativ: cu semnalul stins paznicul se aprinde la loc' || E'\n';
    end;
  end if;

  ---------------------------------------------------------------- 7
  -- Ultima, pentru că șterge toată firma de probă.
  perform set_config('request.jwt.claims',
    json_build_object('role', 'service_role')::text, true);
  begin
    v_rez := public.sterge_datele_firmei(v_deal, false);
    if coalesce((v_rez ->> 'izbutit')::boolean, false) then
      v_izbanda := v_izbanda + 1;
      r := r || format('✅ 7. stergerea firmei a trecut de paznic: %s randuri, %s pasi, facturi ramase %s%s',
             v_rez ->> 'total', v_rez ->> 'pasi',
             (select count(*) from public.invoices where dealership_id = v_deal), E'\n');
    else
      v_caderi := v_caderi + 1;
      r := r || format('❌ 7. stergerea firmei s-a dat inapoi. Ramase: %s%s', v_rez ->> 'ramase', E'\n');
    end if;
  exception when others then
    get stacked diagnostics v_err = message_text;
    v_caderi := v_caderi + 1;
    r := r || '❌ 7. stergerea firmei a picat: ' || v_err || E'\n';
  end;

  ----------------------------------------------------------------
  r := r || format('%s──────── %s trecute, %s cazute ────────%s',
         E'\n', v_izbanda, v_caderi, E'\n');
  raise exception '%', r;
end $$;
