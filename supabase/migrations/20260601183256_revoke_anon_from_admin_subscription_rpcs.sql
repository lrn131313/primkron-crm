-- RECUPERATĂ DIN BAZĂ pe 9 aug 2026.
--
-- Migrarea asta a fost aplicată prin API/MCP, care NU scrie fişierul pe disc.
-- Era înscrisă în `supabase_migrations.schema_migrations` fără corespondent
-- local, deci o reconstruire a bazei de la zero ar fi sărit-o.
-- Conţinutul e exact ce s-a aplicat, luat din coloana `statements`.

-- Hardening (admin-cleanup-1 #8): the 4 admin subscription RPCs are SECURITY
-- DEFINER and each hard-gates on saas_admin (RAISE if not) — so anon calls
-- already fail. But they were GRANTed to anon (+ PUBLIC), which is needless
-- attack surface and trips a security advisor. Revoke anon + PUBLIC; the admin
-- UI calls them as authenticated saas_admin (explicit grant kept), so no impact.
REVOKE EXECUTE ON FUNCTION public.admin_activate_subscription(uuid, text, integer) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_change_plan(uuid, text) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_deactivate_subscription(uuid) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.admin_extend_subscription(uuid, integer, timestamp with time zone) FROM anon, PUBLIC;;
