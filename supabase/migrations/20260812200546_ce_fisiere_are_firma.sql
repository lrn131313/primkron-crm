-- Ce fisiere are firma, in TOATE depozitele, din catalog.
--
-- Depozitele se enumera din `storage.buckets`, nu dintr-o lista scrisa de mana.
-- Se scad doar cele care nu sunt ale dealerului. Directia de siguranta: un
-- depozit nou uitat intra oricum in arhiva (cateva kilobaiti degeaba), pe cand
-- o lista de INCLUDERE ar fi lasat fisierele dealerului pe dinafara fara ca
-- nimeni sa observe.
--
-- Toate depozitele tin fisierele sub `{id_firma}/…` — verificat pe 12 aug 2026
-- pe toate cele 18. Singura exceptie e `primkron-assets`, care e al nostru.
--
-- Se citeste direct din `storage.objects` fiindca lista din API nu intra in
-- subfoldere: ar fi insemnat o cerere pe fiecare nivel, pe fiecare depozit.
create or replace function public.ce_fisiere_are_firma(p_dealership_id uuid)
returns table(depozit text, cale text, marime bigint)
language sql
stable
security definer
set search_path to ''
as $function$
  select o.bucket_id::text,
         o.name::text,
         coalesce((o.metadata->>'size')::bigint, 0)
  from storage.objects o
  where o.bucket_id not in ('primkron-assets', 'arhive-dealeri')
    and o.name like p_dealership_id::text || '/%'
  order by o.bucket_id, o.name;
$function$;

comment on function public.ce_fisiere_are_firma(uuid) is
  'Toate fisierele firmei, din toate depozitele afara de ale noastre. Se citeste din catalogul depozitului, ca sa nu depinda de o lista scrisa de mana.';

revoke all on function public.ce_fisiere_are_firma(uuid) from public, anon, authenticated;
grant execute on function public.ce_fisiere_are_firma(uuid) to service_role;
