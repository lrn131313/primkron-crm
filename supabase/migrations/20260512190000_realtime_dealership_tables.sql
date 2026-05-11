-- Add main transactional tables to the supabase_realtime publication so the
-- client can subscribe to INSERT/UPDATE/DELETE events on them.
--
-- Already in the publication (no-op for these): contracts, notifications,
-- team_messages. We add: sales, cars, sale_payments, customers, tasks,
-- sales_pipeline, invoices. These power the cross-tab + cross-user live
-- sync (useDealershipRealtime hook).
--
-- Note: enabling Realtime on a table only opens the wire protocol — RLS
-- still applies on every event, so users only receive payloads they can
-- read via the existing SELECT policies.

BEGIN;

ALTER PUBLICATION supabase_realtime ADD TABLE public.sales;
ALTER PUBLICATION supabase_realtime ADD TABLE public.cars;
ALTER PUBLICATION supabase_realtime ADD TABLE public.sale_payments;
ALTER PUBLICATION supabase_realtime ADD TABLE public.customers;
ALTER PUBLICATION supabase_realtime ADD TABLE public.tasks;
ALTER PUBLICATION supabase_realtime ADD TABLE public.sales_pipeline;
ALTER PUBLICATION supabase_realtime ADD TABLE public.invoices;

COMMIT;
