-- ============================================================
-- Migration: Add 'mechanic' to app_role enum
-- ============================================================
-- Note: ALTER TYPE ADD VALUE is irreversible in PostgreSQL

ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'mechanic';
