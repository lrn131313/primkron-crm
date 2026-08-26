/* 🟥 Cine plătește prin bancă trebuie să poată fi spus — din panou.
 *
 * Migrarea de dimineață a dat bazei al treilea cuvânt, „transfer". Dar nu
 * exista nicio ușă prin care un om să-l scrie: `acorda_plan` e închisă pentru
 * utilizatorii logați (măsurat: `42501 permission denied`), iar coaja prin care
 * trebuia să treacă panoul cerea mereu „acordat", adică gratis.
 *
 * Ce se vedea: butonul „Dă-i acces" din Lead-uri nu făcea nimic. E mort din
 * 12 august 2026, când o migrare de drepturi a închis funcția din spate și a
 * notat în comentariu că „panoul merge în continuare prin coajă" — dar nimeni
 * n-a mutat panoul pe coajă.
 *
 * Ce face migrarea:
 *   1. coaja `admin_activate_subscription` primește `p_motiv`, ca omul care dă
 *      accesul să spună dacă e probă gratuită sau firmă care plătește;
 *   2. o funcție nouă, `admin_schimba_calea_platii`, pentru dealerii care
 *      EXISTĂ deja — azi toți au calea goală, deci fără ea n-ar fi nicio
 *      cale de ieșire din „nu se știe pe ce cale a intrat firma asta".
 *
 * Pentru dealer: cine plătește prin bancă primește factură, iar cine e în
 * probă nu — și amândouă se pot spune dintr-un singur loc.
 */

/* Coaja e ușa panoului. Funcția din spate rămâne închisă: aici se intră. */
drop function if exists public.admin_activate_subscription(uuid, text, integer);

create or replace function public.admin_activate_subscription(
  p_user_id       uuid,
  p_plan_code     text,
  p_duration_days integer default 30,
  p_motiv         text    default 'acordat'
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if p_duration_days < 1 or p_duration_days > 3650 then
    raise exception 'Durata trebuie sa fie intre 1 si 3650 de zile.';
  end if;

  /* „plata" e cuvântul SERVERULUI: îl scrie casa de marcat când chiar a
     încasat, nu un om care apasă un buton. Dacă s-ar putea scrie de aici,
     panoul ar putea declara încasată o sumă care n-a intrat niciodată. */
  if p_motiv not in ('acordat', 'transfer') then
    raise exception 'Din panou se dă acces fie ca probă gratuită („acordat"), fie ca firmă care plătește prin bancă („transfer"). „%" nu se scrie de aici.', p_motiv
      using errcode = 'check_violation',
            hint    = 'Calea „plata" o scrie singur serverul, când Stripe confirmă încasarea.';
  end if;

  return public.acorda_plan(
    p_user_id,
    p_plan_code,
    now() + (p_duration_days || ' days')::interval,
    p_motiv
  );
end;
$function$;


/* 🟥 Îndreptarea căii la un dealer care există deja.
 *
 * Mesajul pe care îl arată factura când calea lipsește îi spune omului „schimbă
 * calea din fișa dealerului". Fără funcția asta, mesajul ar trimite către o ușă
 * care nu există — iar cele șase abonamente de azi, toate cu calea goală, n-ar
 * avea nicio ieșire.
 */
create or replace function public.admin_schimba_calea_platii(
  p_dealership_id uuid,
  p_motiv         text
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_apelant uuid;
  v_sub     uuid;
  v_vechi   text;
  v_stripe  text;
begin
  v_apelant := auth.uid();
  if not exists (
    select 1 from public.user_roles
    where user_id = v_apelant and role = 'saas_admin'
  ) then
    raise exception 'Acces interzis: doar staff Primkron poate schimba calea plății.'
      using errcode = '42501';
  end if;

  if p_motiv not in ('acordat', 'transfer') then
    raise exception 'Calea se scrie „acordat" (i-am dat noi, gratis) sau „transfer" (plătește prin bancă). „%" nu e o cale.', p_motiv
      using errcode = 'check_violation',
            hint    = 'Calea „plata" o scrie singur serverul, când Stripe confirmă încasarea.';
  end if;

  /* Același rând pe care îl prelungește `admin_extend_subscription`: cel mai
     nou abonament al firmei. Dacă cele două ar alege altfel, ai schimba calea
     unui rând și ai prelungi altul. */
  select id, motiv, stripe_subscription_id
    into v_sub, v_vechi, v_stripe
    from public.subscriptions
   where dealership_id = p_dealership_id
   order by created_at desc
   limit 1;

  if v_sub is null then
    raise exception 'Firma nu are niciun abonament căruia să-i schimbi calea.'
      using errcode = 'no_data_found';
  end if;

  /* 🟥 Un abonament ținut de Stripe își știe singur calea. Dacă un om ar
     putea-o muta pe „transfer", facturile s-ar face de două ori: o dată din
     semnalul lui Stripe și o dată cu mâna. */
  if v_stripe is not null then
    raise exception 'Abonamentul e ținut de Stripe (%), deci calea lui o scrie casa de marcat, nu panoul.', v_stripe
      using errcode = 'check_violation',
            hint    = 'Dacă firma a trecut pe plată prin bancă, abonamentul din Stripe trebuie oprit întâi.';
  end if;

  update public.subscriptions
     set motiv = p_motiv, updated_at = now()
   where id = v_sub;

  insert into public.admin_audit_log (admin_id, action, entity_type, entity_id, entity_name, details)
  values (
    v_apelant, 'schimba_calea_platii', 'subscription', v_sub::text, p_dealership_id::text,
    jsonb_build_object('dealership_id', p_dealership_id, 'calea_veche', v_vechi, 'calea_noua', p_motiv)
  );

  return jsonb_build_object(
    'ok', true,
    'subscription_id', v_sub,
    'calea_veche', v_vechi,
    'calea_noua', p_motiv
  );
end;
$function$;
