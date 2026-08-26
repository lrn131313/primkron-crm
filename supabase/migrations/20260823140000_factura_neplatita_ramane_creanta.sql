/* ═══════════════════════════════════════════════════════════════════════════
   Factura neplătită rămâne o CREANŢĂ. Nu se mai stornează singură.

   ## Ce se întâmpla

   Un ceas de noapte — `stornarea-facturilor-neplatite`, zilnic la 00:05 —
   lua orice factură de abonament trecută de scadenţă şi neplătită, îi făcea
   storno automat, şi trecea abonamentul pe „expirat".

   Motivul scris pe storno era: „Accesul a fost oprit în aceeaşi zi, deci
   serviciul nu a fost prestat pentru perioada facturată."

   ## De ce se opreşte

   1. **N-are temei legal.** Neîncasarea de la o FIRMĂ nu dă dreptul la
      ajustarea bazei de TVA. Art. 287 Cod fiscal: falimentul (lit. d) cere
      hotărâre judecătorească; regula creanţei neîncasate la 12 luni (lit. f)
      e numai pentru beneficiari persoane fizice. Un storno „fiindcă n-a
      plătit" micşorează TVA-ul colectat fără temei — la control se
      reîntregeşte, cu dobânzi şi penalităţi.

   2. **Motivul scris pe el era neadevărat.** Serviciul CHIAR a fost prestat,
      cele cinci zile de graţie. Iar de ieri factura scrie negru pe alb
      perioada de prestare, deci hârtia şi stornarea se contrazic la vedere.

   3. **Se strica singură.** Măsurat 23 aug 2026, capăt-la-capăt, într-o
      tranzacţie anulată: factură pe 1 sept, scadenţa 6 sept → storno automat
      în noaptea de 7 → dealerul plăteşte pe 10 → banii intră, actul STORNAT e
      bifat „achitată", iar luna rămâne încuiată (originalul nu primeşte
      `deleted_at`, deci blochează şi paza de suprapunere, şi constrângerea de
      excludere). Încasare fără document valabil, fără drum de întoarcere.

   Ce rămâne: **accesul se închide în ziua 5** — aia e pârghia. Factura rămâne
   întreagă şi neîncasată, ca orice creanţă.

   ## Ce ia locul ceasului vechi

   Ceasul făcea DOUĂ lucruri; doar unul era greşit. Al doilea — trecerea pe
   „expirat" — trebuie să rămână, altfel:
     · `reconcile_dealership_active_status` nu mai stinge firma (partea a treia
       a ei cere `status in ('expired','cancelled')`);
     · rândul ar rămâne „suspendat" la nesfârşit, deşi accesul s-a închis demult.

   Aşa că îl înlocuim cu unul care întreabă CEASUL, nu factura:
   `expira_abonamentele_fara_acces()`. E mai bun decât cel vechi din două
   motive — nu depinde de existenţa unei facturi (un dealer căruia nu i s-a
   emis niciodată una tot expiră), şi nu atinge niciun act fiscal.

   Ora rămâne 00:05, ÎNAINTE de reconcilierea de la 00:10, exact ca înainte:
   starea nouă trebuie să fie scrisă când trece reconcilierea, altfel firma ar
   rămâne o zi întreagă marcată activă după ce accesul i s-a tăiat.
   ═══════════════════════════════════════════════════════════════════════════ */

-- ── 1. Ceasul vechi pleacă ─────────────────────────────────────────────────
select cron.unschedule('stornarea-facturilor-neplatite');
drop function if exists public.stornarea_facturilor_neplatite();


-- ── 2. Ce ia locul: expirarea se citeşte de pe CEAS, nu de pe factură ──────
create or replace function public.expira_abonamentele_fara_acces()
returns jsonb
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
set "TimeZone" to 'Europe/Bucharest'
as $function$
declare
  v_expirate int := 0;
  v_lista    text[] := '{}';
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'expira_abonamentele_fara_acces: doar service_role (ceasul de noapte).'
      using errcode = '42501';
  end if;

  /* Singura întrebare: mai dă abonamentul acces? `abonamentul_da_acces` ştie
     şi stările, şi cele cinci zile de graţie — nu se socoteşte a doua oară
     aici. Vezi [[feedback_trei_ceasuri_pe_acelasi_drum]].

     `cancelled` NU se atinge: omul a plecat de bunăvoie, iar starea aia e
     informaţie despre CUM a plecat, nu despre acces.

     🟥 Nici `trial`. Probele au deja ceasul lor — `expire_trials_to_target_plan`
     bate la aceeaşi oră (00:05) şi le trece tot pe `expired`. Doi măturători
     peste aceleaşi rânduri, în acelaşi minut, e o cursă degeaba. */
  with schimbate as (
    update public.subscriptions s
       set status = 'expired', updated_at = now()
     where s.status in ('active', 'suspended')
       and s.current_period_end is not null
       and not public.abonamentul_da_acces(s.status, s.current_period_end)
    returning s.id, s.dealership_id, s.status
  )
  select count(*), coalesce(array_agg(dealership_id::text), '{}')
    into v_expirate, v_lista
    from schimbate;

  return jsonb_build_object('expirate', v_expirate, 'firme', to_jsonb(v_lista));
end;
$function$;

revoke all on function public.expira_abonamentele_fara_acces()
  from public, anon, authenticated;

select cron.schedule(
  'expirarea-abonamentelor',
  '5 0 * * *',
  $$do $bataie$
    declare v_raport jsonb;
    begin
      perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
      v_raport := public.expira_abonamentele_fara_acces();
      raise log 'expirarea abonamentelor: %', v_raport;
    end
  $bataie$;$$
);
