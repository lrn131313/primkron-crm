-- WhatsApp integration — Phase 1, step 7: realtime publication
-- Adds whatsapp_messages + whatsapp_conversations to supabase_realtime so
-- Postgres Changes subscriptions deliver INSERT/UPDATE events to clients.

ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_messages;
ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_conversations;

-- REPLICA IDENTITY FULL allows UPDATE payloads to carry the full row,
-- not just primary key — required for precise client-side cache patching
-- on status transitions (pending -> sent -> delivered -> read).
ALTER TABLE public.whatsapp_messages REPLICA IDENTITY FULL;
ALTER TABLE public.whatsapp_conversations REPLICA IDENTITY FULL;
