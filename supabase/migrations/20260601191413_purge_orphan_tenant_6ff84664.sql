-- RECUPERATĂ DIN BAZĂ pe 9 aug 2026.
--
-- Migrarea asta a fost aplicată prin API/MCP, care NU scrie fişierul pe disc.
-- Era înscrisă în `supabase_migrations.schema_migrations` fără corespondent
-- local, deci o reconstruire a bazei de la zero ar fi sărit-o.
-- Conţinutul e exact ce s-a aplicat, luat din coloana `statements`.

-- Orphaned tenant cleanup. dealership 6ff84664 was deleted abnormally (cascade
-- bypassed — likely a PITR/replica-role op), stranding ~36 child rows + a
-- dangling profile (test.onboarding@test.com) that inflated admin_dashboard_stats
-- by 1 user. Re-insert a stub dealership and DELETE it so the schema's own CASCADE
-- graph (57 child FKs) purges every child table in the correct order. User
-- triggers on dealerships are disabled around the stub so the INSERT doesn't fire
-- notify_new_dealer_signup (spurious email) and the DELETE doesn't fire the
-- storage-cleanup HTTP call. Atomic: any failure rolls the whole thing back,
-- incl. the trigger state. Prereqs verified: tasks_created_by_fkey is NO ACTION
-- (deferred), zero admin_invites / contract_party_snapshots rows for this tenant.
ALTER TABLE public.dealerships DISABLE TRIGGER USER;

INSERT INTO public.dealerships (id, company_name, cui, email)
VALUES ('6ff84664-e770-483c-a1aa-91c75028f7e4', '__ORPHAN_PURGE__', '__PURGE__', 'purge@purge.invalid');

DELETE FROM public.dealerships WHERE id = '6ff84664-e770-483c-a1aa-91c75028f7e4';

ALTER TABLE public.dealerships ENABLE TRIGGER USER;

-- The profile was cascade-deleted with the tenant; remove the now-parentless
-- role + auth user (guarded by the known test email).
DELETE FROM public.user_roles WHERE user_id = 'be00435d-3847-4c59-9695-3bab48ceb77e';
DELETE FROM auth.users
WHERE id = 'be00435d-3847-4c59-9695-3bab48ceb77e' AND email = 'test.onboarding@test.com';;
