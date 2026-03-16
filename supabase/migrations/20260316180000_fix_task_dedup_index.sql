-- Fix CRITICAL #4: Race condition on task deduplication in run-automations
-- Add unique partial index to prevent duplicate tasks at the database level

-- Partial unique index: only one pending/overdue task per (dealership, title, customer, car)
-- Uses COALESCE to handle NULL customer/car IDs (NULLs are distinct in unique indexes)
CREATE UNIQUE INDEX IF NOT EXISTS idx_tasks_dedup_pending
  ON public.tasks (
    dealership_id,
    title,
    COALESCE(related_customer_id, '00000000-0000-0000-0000-000000000000'::uuid),
    COALESCE(related_car_id, '00000000-0000-0000-0000-000000000000'::uuid)
  )
  WHERE status IN ('pending', 'overdue');
