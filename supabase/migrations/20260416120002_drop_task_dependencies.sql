-- Remove task_dependencies + circular-dependency trigger + function
drop trigger if exists trigger_check_circular_dependency on public.task_dependencies;
drop function if exists public.check_circular_dependency() cascade;
drop table if exists public.task_dependencies cascade;
