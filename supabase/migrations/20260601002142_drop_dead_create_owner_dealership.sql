-- RECUPERATĂ DIN BAZĂ pe 9 aug 2026.
--
-- Migrarea asta a fost aplicată prin API/MCP, care NU scrie fişierul pe disc.
-- Era înscrisă în `supabase_migrations.schema_migrations` fără corespondent
-- local, deci o reconstruire a bazei de la zero ar fi sărit-o.
-- Conţinutul e exact ce s-a aplicat, luat din coloana `statements`.

-- Cleanup: drop the dead create_owner_dealership RPC. Superseded by
-- accept_dealership_invitation (create-on-accept). Verified zero callers:
-- no frontend .rpc(), no edge function, no DB function/trigger references it.
-- It also carried the same stale bug as the (now-fixed) accept RPC had
-- (user_roles INSERT with a non-existent dealership_id column), so it would
-- have failed if ever called. Safe to remove.
DROP FUNCTION IF EXISTS public.create_owner_dealership(uuid, text);;
