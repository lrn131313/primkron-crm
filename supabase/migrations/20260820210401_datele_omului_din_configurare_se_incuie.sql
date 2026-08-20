/* Şi datele OMULUI din configurare se încuie când se termină configurarea.
 *
 * ## Ce se vedea
 *
 * Pe primkron.ro/cont, în cutia „DATELE TALE", proprietarul HardTech îşi putea
 * rescrie prenumele, numele şi telefonul. Măsurat pe bază, ca el însuşi, în
 * tranzacţii anulate: ambele treceau. Numele lui se tipăreşte pe contracte, pe
 * procesele-verbale şi pe cererile de finanţare — „întocmit de".
 *
 * Ownerul, 20 aug 2026, arătând spre ecranul acela: „nu se schimba nici astea
 * din onboarding."
 *
 * ## Regula
 *
 * Aceeaşi ca la firmă: cât ţine configurarea, se corectează liber; după ultimul
 * „Continuă", îngheaţă. Se schimbă prin office@primkron.ro.
 *
 * ## Ce NU se încuie, şi de ce
 *
 * · **Fişa unui agent.** Configurarea scrie DOAR fişa proprietarului (pasul 3).
 *   Un agent invitat luna viitoare n-a trecut prin ea — încuiat, n-ar putea
 *   nici măcar să-şi scrie numele o dată.
 * · **`full_name`.** Se recalculează singur din prenume+nume
 *   (`sync_profile_full_name`), deci păzirea celor două îl păzeşte şi pe el.
 * · **E-mailul de logare.** Nu-l scrie configurarea; e cheia contului şi are
 *   drumul lui.
 */
create or replace function public._datele_omului_se_incuie_dupa_configurare()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare
  /* Exact ce scrie pasul 3 din configurare în `profiles`. O singură listă,
     citită şi de ieşirea rapidă şi de mesaj. */
  v_campuri constant text[][] := array[
    ['first_name', 'prenumele'],
    ['last_name',  'numele'],
    ['phone',      'telefonul'],
    ['position',   'funcţia']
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

  if array_length(v_blocate, 1) is null then
    return new;
  end if;

  -- Migrări, cheia de server, RPC-uri SECURITY DEFINER: trec.
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  -- Uşa de scăpare: echipa Primkron.
  if public.is_saas_admin(auth.uid()) then
    return new;
  end if;

  /* Doar fişa proprietarului, şi doar după ce configurarea firmei lui s-a
     terminat. Fără rând de progres = neterminat. */
  if not exists (
    select 1
      from public.user_roles ur
      join public.onboarding_progress op on op.dealership_id = old.dealership_id
     where ur.user_id = old.id
       and ur.role = 'owner'::app_role
       and op.is_complete
  ) then
    return new;
  end if;

  raise exception
    'Datele completate la configurare nu se mai schimbă din aplicaţie: %. Scrie-ne la office@primkron.ro şi le modificăm noi.',
    array_to_string(v_blocate, ', ')
    using errcode = 'insufficient_privilege',
          hint = 'Numele tău apare pe contractele deja semnate, de aceea se schimbă doar prin echipa Primkron.';
end;
$function$;

create trigger profiles_datele_din_configurare_se_incuie
  before update on public.profiles
  for each row
  execute function public._datele_omului_se_incuie_dupa_configurare();
