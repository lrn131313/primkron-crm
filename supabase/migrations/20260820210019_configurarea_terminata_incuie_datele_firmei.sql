/* Datele din configurare se încuie CÂND SE TERMINĂ CONFIGURAREA.
 *
 * ## Ce se vedea
 *
 * HardTech Motors are configurarea terminată din 5 februarie. Măsurat azi, ca
 * proprietar real, în tranzacţii anulate: îşi putea schimba singur calitatea de
 * plătitor de TVA, site-ul, reprezentantul legal, şi îşi putea ADĂUGA al doilea
 * cont bancar. Toate patru ajung pe hârtii pe care le semnează cineva.
 *
 * ## Regula, aşa cum a cerut-o ownerul (20 aug 2026)
 *
 * „Odată ce ai completat onboarding-ul, acele date se blochează şi nu mai pot
 * fi editate. Dacă vor să schimbe ceva, contactează suportul."
 *
 * Deci lacătul nu se mai uită la CE scrie în rubrică, ci la DACĂ s-a terminat
 * configurarea. Cât ţine configurarea, omul îşi corectează liber ce a greşit la
 * tastat. După ce apasă ultimul „Continuă", rubricile îngheaţă — pline sau
 * goale.
 *
 * Comparaţie: un formular la notar. Cât îl completezi, tai şi rescrii cât vrei.
 * Odată semnat şi depus, se schimbă doar prin ghişeu.
 *
 * ⚠️ Varianta de dimineaţă îngheţa doar rubricile DEJA SCRISE, ca să nu rămână
 * cineva blocat cu capitalul social gol. Argumentul era greşit de două ori:
 * datele vechi sunt de test (nu se proiectează după ele), iar cine rămâne cu o
 * rubrică goală NU e blocat — echipa Primkron o completează. Uşa de scăpare
 * există chiar în funcţia asta.
 *
 * ## Ce se schimbă faţă de ieri
 *
 * · lista e ACUM UNA SINGURĂ, citită şi de ieşirea rapidă şi de mesaj (când
 *   erau două, una rămânea în urmă — clasa de defecte „liste scrise de mână");
 * · intră în listă `vat_payer`, `website`, `representative_name`,
 *   `representative_title`;
 * · se încuie TOATE conturile bancare, nu doar primul: ownerul a hotărât că pe
 *   factură apar amândouă, deci al doilea nu mai e o notiţă internă.
 */
create or replace function public._antetul_firmei_se_incuie_odata_scris()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare
  /* Exact ce scrie configurarea în `dealerships` — pasul 1 şi pasul de
     documente. O rubrică pe care configurarea NU o cere (seria buletinului
     reprezentantului, de pildă) nu se încuie: n-are unde să fi fost confirmată. */
  v_campuri constant text[][] := array[
    ['company_name',         'denumirea firmei'],
    ['cui',                  'CUI-ul'],
    ['reg_commerce',         'numărul din registrul comerţului'],
    ['capital_social',       'capitalul social'],
    ['vat_payer',            'calitatea de plătitor de TVA'],
    ['address',              'adresa'],
    ['city',                 'oraşul'],
    ['county',               'judeţul'],
    ['postal_code',          'codul poştal'],
    ['phone',                'telefonul'],
    ['email',                'e-mailul'],
    ['website',              'site-ul'],
    ['bank_accounts',        'conturile bancare'],
    ['representative_name',  'reprezentantul legal'],
    ['representative_title', 'calitatea reprezentantului']
  ];
  v_vechi jsonb := to_jsonb(old);
  v_nou   jsonb := to_jsonb(new);
  v_blocate text[] := '{}';
  i int;
begin
  for i in 1 .. array_length(v_campuri, 1) loop
    if v_nou -> v_campuri[i][1] is distinct from v_vechi -> v_campuri[i][1] then
      v_blocate := v_blocate || v_campuri[i][2];
    end if;
  end loop;

  /* Nimic din configurare nu s-a mişcat. Ieşim înainte de orice altă
     întrebare: declanşatorul nu are voie să coste ceva la salvarea unei
     coloane care nu-l priveşte. */
  if array_length(v_blocate, 1) is null then
    return new;
  end if;

  -- Migrări, cheia de server, RPC-uri SECURITY DEFINER: trec.
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  -- Uşa de scăpare: echipa Primkron. „Ne cauţi pe noi."
  if public.is_saas_admin(auth.uid()) then
    return new;
  end if;

  -- Cât ţine configurarea, se corectează liber. Lipsa rândului de progres
  -- numără tot ca neterminat.
  if not exists (
    select 1 from public.onboarding_progress op
     where op.dealership_id = old.id and op.is_complete
  ) then
    return new;
  end if;

  raise exception
    'Datele completate la configurare nu se mai schimbă din aplicaţie: %. Scrie-ne la office@primkron.ro şi le modificăm noi.',
    array_to_string(v_blocate, ', ')
    using errcode = 'insufficient_privilege',
          hint = 'Apar pe facturi şi contracte deja semnate, de aceea se schimbă doar prin echipa Primkron.';
end;
$function$;
