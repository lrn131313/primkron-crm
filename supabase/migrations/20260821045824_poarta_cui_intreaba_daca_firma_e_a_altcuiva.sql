-- Poarta de dinaintea plăţii întreabă „e a ALTCUIVA?", nu „există?".
--
-- Ce se vedea
-- -----------
-- Un dealer căruia îi dăm un plan de probă din panou (40 de zile, fără Stripe)
-- primeşte o firmă cu CUI-ul LUI. Când proba se termină, apasă „Plătește" pe
-- ecranul de expirare şi ajunge pe site, la `/plata`. Acolo poarta întreabă
-- „CUI-ul ăsta are deja cont?", primeşte DA — fiindcă e chiar firma lui — şi îl
-- trimite la o pagină fără ieşire („intră în cont", „acasă", sau scrie-ne pe
-- mail). Adică exact colectarea manuală pe care voiam s-o scoatem.
--
-- Măsurat 21 aug 2026: `firma_are_deja_cont` întoarce `true` pentru TOATE cele
-- 6 firme din bază, deci şi pentru fiecare patron întrebând despre a lui.
--
-- Comparaţie: paznicul de la bloc te opreşte la uşă fiindcă „la apartamentul 12
-- stă deja cineva". Da — tu.
--
-- Ce se schimbă
-- -------------
-- Întrebarea primeşte şi CINE întreabă. Firma găsită nu se pune la socoteală
-- dacă e a celui care întreabă. Regula „un dealership pe un CUI" rămâne
-- ÎNTREAGĂ: pentru firma altcuiva răspunsul e acelaşi DA de până acum, iar
-- lacătul adevărat (indexul unic pe `cui_cifre`) n-a fost atins.
--
-- De ce se DĂ JOS forma cu un singur argument
-- -------------------------------------------
-- Un al doilea `firma_are_deja_cont(text)` alături de `firma_are_deja_cont(
-- text, uuid default null)` ar face chemarea cu un singur argument ambiguă, iar
-- PostgREST ar da eroare. Aşa rămâne o singură funcţie, iar chemarea veche (de
-- la înregistrare, unde omul încă n-are cont) cade pe `null` şi se poartă exact
-- ca înainte.
--
-- Drepturi: funcţia rămâne doar pentru server. Santinela ia `anon` şi PUBLIC
-- singură; `authenticated` se scoate ANUME, altfel l-ar primi din implicitul
-- Supabase — iar întrebarea asta e un oracol: „firma X are cont la voi?".

drop function if exists public.firma_are_deja_cont(text);

create or replace function public.firma_are_deja_cont(
  p_cui     text,
  p_user_id uuid default null
) returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1
      from public.dealerships d
     where public.cui_cifre(d.cui) = public.cui_cifre(p_cui)
       -- Firma LUI nu-l blochează pe el. Fără cine întreabă (înregistrare),
       -- întrebarea rămâne cea veche.
       and (
         p_user_id is null
         or not exists (
           select 1
             from public.profiles pr
            where pr.id = p_user_id
              and pr.dealership_id = d.id
         )
       )
  )
$function$;

revoke all on function public.firma_are_deja_cont(text, uuid) from public;
revoke all on function public.firma_are_deja_cont(text, uuid) from authenticated;
