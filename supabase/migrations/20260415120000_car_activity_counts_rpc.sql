-- RPC: get activity log counts per entity_type for a car
-- Mirror of get_activity_counts(p_customer_id) but filtered by car_id.
-- Returns real totals from DB, not limited by pagination.
create or replace function get_car_activity_counts(p_car_id uuid)
returns jsonb
language sql
stable
security definer
as $$
  select coalesce(
    jsonb_object_agg(entity_type, cnt),
    '{}'::jsonb
  )
  from (
    select entity_type, count(*)::int as cnt
    from activity_log
    where car_id = p_car_id
      and entity_type is not null
    group by entity_type
  ) sub;
$$;
