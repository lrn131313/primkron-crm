-- RPC: get activity log counts per entity_type for a customer
-- Returns real totals from DB, not limited by pagination
create or replace function get_activity_counts(p_customer_id uuid)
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
    where customer_id = p_customer_id
      and entity_type is not null
    group by entity_type
  ) sub;
$$;
