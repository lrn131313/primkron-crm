-- RPC: check if a test drive overlaps with existing ones for the same car
-- Returns true if there IS a conflict
create or replace function check_td_overlap(
  p_car_id uuid,
  p_date timestamptz,
  p_duration_minutes int,
  p_exclude_td_id uuid default null
)
returns boolean
language sql
stable
security definer
as $$
  select exists (
    select 1
    from test_drives
    where car_id = p_car_id
      and status not in ('cancelled', 'no_show')
      and test_drive_date is not null
      and test_drive_duration is not null
      and (p_exclude_td_id is null or id != p_exclude_td_id)
      and test_drive_date < (p_date + (p_duration_minutes || ' minutes')::interval)
      and (test_drive_date + (test_drive_duration || ' minutes')::interval) > p_date
  );
$$;

-- RPC: check if a car has an active (scheduled/in_progress) test drive
-- Returns the active TD id + customer info, or null
create or replace function get_active_td_for_car(p_car_id uuid)
returns table (
  td_id uuid,
  td_status text,
  customer_id uuid,
  customer_first_name text,
  customer_last_name text,
  customer_company_name text,
  customer_type text
)
language sql
stable
security definer
as $$
  select
    td.id as td_id,
    td.status as td_status,
    c.id as customer_id,
    c.first_name as customer_first_name,
    c.last_name as customer_last_name,
    c.company_name as customer_company_name,
    c.customer_type
  from test_drives td
  join customers c on c.id = td.customer_id
  where td.car_id = p_car_id
    and td.status in ('scheduled', 'in_progress')
  order by td.created_at desc
  limit 1;
$$;
