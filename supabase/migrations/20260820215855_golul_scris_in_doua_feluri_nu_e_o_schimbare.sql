/* „Gol" scris în două feluri nu e o schimbare.
   ------------------------------------------------------------------
   CE SE VEDEA: HardTech Motors n-are cod poştal şi n-are site — a intrat
   în CRM pe vremea când configurarea nu le cerea. Owner-ul deschide
   Setări → Firmă → Editează ca să-şi scrie seria buletinului (rubrică
   liberă, neîncuiată), apasă Salvează şi primeşte:

     „Datele completate la configurare nu se mai schimbă din aplicaţie:
      codul poştal, site-ul."

   Nu se atinsese de codul poştal. Formularul îl trimitea singur.

   DE CE: în bază rubrica goală e `null`. Pe ecran, o căsuţă de text goală
   e `''` (şir gol) — formularul citeşte `dealership.postal_code || ''`,
   fiindcă un `<input>` nu poate ţine „nimic", doar „text de zero litere".
   Aşa că la salvare pleacă `''` acolo unde baza avea `null`, iar lacătul
   compara brut: `null` ≠ `''` ⇒ „s-a schimbat codul poştal" ⇒ refuz.

   Rezultat: un dealer cu O SINGURĂ rubrică încuiată goală nu mai putea
   salva NIMIC din formularul ăla, nici măcar rubricile lăsate deschise
   anume pentru el. Lacătul nu păzea o schimbare, bloca o uşă.

   CE SCHIMBĂ: înainte de comparaţie, „gol" se aduce la o singură formă —
   `null`, şirul gol, şirul din spaţii şi lista goală înseamnă acelaşi
   lucru: n-a scris nimeni nimic acolo. Restul regulii rămâne neatins:
   rubricile ÎNCUIATE stau încuiate, pline sau goale (a scrie ceva într-o
   rubrică încuiată goală tot se refuză — se face prin office@primkron.ro).
   Se deschide doar cazul „n-am atins-o, dar formularul a trimis-o".      */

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
  v_a jsonb;
  v_b jsonb;
  i int;
begin
  for i in 1 .. array_length(v_campuri, 1) loop
    v_a := v_vechi -> v_campuri[i][1];
    v_b := v_nou   -> v_campuri[i][1];

    /* „Nimic" scris în patru feluri: lipsă, text gol, text din spaţii,
       listă goală. Formularul nu poate trimite `null` dintr-un `<input>`,
       deci fără pasul ăsta lacătul ar citi o schimbare acolo unde omul
       n-a atins nimic. */
    if jsonb_typeof(v_a) = 'string' and btrim(v_a #>> '{}') = '' then v_a := 'null'::jsonb; end if;
    if jsonb_typeof(v_b) = 'string' and btrim(v_b #>> '{}') = '' then v_b := 'null'::jsonb; end if;
    if v_a = '[]'::jsonb then v_a := 'null'::jsonb; end if;
    if v_b = '[]'::jsonb then v_b := 'null'::jsonb; end if;

    if v_a is distinct from v_b then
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
