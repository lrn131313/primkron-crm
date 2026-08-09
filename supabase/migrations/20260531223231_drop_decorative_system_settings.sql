-- RECUPERATĂ DIN BAZĂ pe 9 aug 2026.
--
-- Migrarea asta a fost aplicată prin API/MCP, care NU scrie fişierul pe disc.
-- Era înscrisă în `supabase_migrations.schema_migrations` fără corespondent
-- local, deci o reconstruire a bazei de la zero ar fi sărit-o.
-- Conţinutul e exact ce s-a aplicat, luat din coloana `statements`.

-- Sub-project E (settings cleanup): remove the 4 decorative system settings.
-- Audit (verified repo-wide 2026-05-31): only `maintenance_mode` (ProtectedRoute) and
-- `default_trial_days` (invite trial default, wired this session) are consumed by app code.
-- platform_name / support_email / max_users_per_dealership / max_cars_per_dealership are
-- read NOWHERE (their "used in email templates / enforced at create" descriptions were
-- aspirational). Per the no-decorative-toggles rule + user decision, drop the rows.
DELETE FROM public.system_settings
WHERE key IN (
  'platform_name',
  'support_email',
  'max_users_per_dealership',
  'max_cars_per_dealership'
);;
