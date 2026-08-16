-- 🟥 Regula „comanda cu factură nu se șterge" era scrisă în TREI locuri.
--
--   1. `delete_service_order_cascade` — un `count(*)` scris în funcție;
--   2. `get_service_order_delete_impact` — grupul îmbucat `blockers`;
--   3. `src/hooks/useServiceOrderDelete.ts` — o interogare în TypeScript,
--      care construia singură eticheta, ruta și explicația.
--
-- Trei copii ale aceleiași reguli înseamnă că, într-o zi, două dintre ele spun
-- altceva. E clasa de bug care a produs deja aici liste de câmpuri scrise de
-- mână, enumerări care sar mesele-copil și porți „e gata?" care sar pași.
--
-- Și a patra problemă, mai urâtă: niciuna nu era în bază la ștergere. Un
-- `.from('service_orders').delete()` din browser trecea pe lângă toate trei.
--
-- Acum e o singură funcție, `get_service_order_delete_blockers`, cu ACEEAȘI
-- formă ca surorile ei (cars / customers / sales / invoices). O cheamă RPC-ul,
-- o cheamă ecranul, o cheamă declanșatorul.
--
-- ⚠️ Migrarea imediat următoare (`repar_coada_stersei_de_comanda_service`)
-- repară coada lui `delete_service_order_cascade`, pe care am reconstituit-o
-- aici dintr-o sursă citită trunchiat. Citește-le ca pe una singură.

create or replace function public.get_service_order_delete_blockers(p_service_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_dealership_id uuid;
  v_order_dealership uuid;
  v_blockers jsonb;
begin
  select dealership_id into v_dealership_id
    from public.profiles where id = auth.uid();
  if v_dealership_id is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  select dealership_id into v_order_dealership
    from public.service_orders where id = p_service_order_id;
  if v_order_dealership is null or v_order_dealership <> v_dealership_id then
    raise exception 'service order not found' using errcode = '42501';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'entity_type', 'invoice',
        'id', i.id::text,
        'label', 'Factura ' || coalesce(nullif(i.invoice_number, ''), i.id::text),
        'route', '/facturi/' || i.id::text,
        'hint', case
                  when i.anaf_status in ('sent', 'accepted')
                    then 'Factura a plecat la ANAF. Corecția se face prin storno.'
                  when i.series_id is not null
                    then 'Factura are număr din seria fiscală. Nu se șterge — se anulează sau se stornează.'
                  else 'Dezleagă factura de comandă sau șterge-o, dacă e încă ciornă.'
                end
      )
      order by i.invoice_number nulls last
    ),
    '[]'::jsonb
  )
  into v_blockers
  from public.invoices i
  where i.service_order_id = p_service_order_id
    and i.deleted_at is null;

  return v_blockers;
end;
$function$;

revoke all on function public.get_service_order_delete_blockers(uuid) from anon;

-- Şi paznicul din bază, ca uşa din spate să fie la fel de închisă.
drop trigger if exists trg_paznicul_stergerii on public.service_orders;
create trigger trg_paznicul_stergerii
  before delete on public.service_orders
  for each row execute function public._paznicul_stergerii('get_service_order_delete_blockers');
