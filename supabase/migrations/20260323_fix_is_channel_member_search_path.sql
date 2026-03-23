-- Fix: set search_path to empty string for security (prevents search_path injection)
ALTER FUNCTION public.is_channel_member(uuid) SET search_path = '';
