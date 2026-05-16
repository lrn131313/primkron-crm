-- Advisors audit — SEC-E1 (CRITICAL)
-- get_advisors security: security_definer_view on public.user_task_workload.
--
-- Verified live: the view has no reloptions (so it runs SECURITY DEFINER as
-- owner `postgres`, bypassing RLS), anon + authenticated can SELECT it, and
-- its body joins profiles ⋈ tasks with NO dealership filter and groups by
-- p.dealership_id. Net effect: any caller sees every user's name,
-- dealership_id and task counts across ALL dealerships — a cross-tenant leak.
--
-- Not queried by app code (only appears in generated types.ts as a
-- referencedRelation). security_invoker makes the view honor the querying
-- user's RLS on profiles + tasks (both are dealership-scoped), which yields
-- the correct per-tenant result.

ALTER VIEW public.user_task_workload SET (security_invoker = true);
