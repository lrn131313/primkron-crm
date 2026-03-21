-- Add notification preferences and language to profiles
-- Part of Account Section (Faza 1)

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS notification_preferences jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS language text DEFAULT 'ro';

-- Notification preferences JSONB structure:
-- {
--   "lead_assigned": { "in_app": true, "email": true },
--   "task_due": { "in_app": true, "email": true },
--   "task_overdue": { "in_app": true, "email": false },
--   "deal_won": { "in_app": true, "email": true },
--   "deal_lost": { "in_app": true, "email": false },
--   "test_drive_scheduled": { "in_app": true, "email": false },
--   "chat_mention": { "in_app": true, "email": false },
--   "chat_private": { "in_app": true, "email": false },
--   "team_announcement": { "in_app": true, "email": true },
--   "quiet_hours": { "enabled": false, "start": "22:00", "end": "07:00" },
--   "digest": "instant"
-- }

COMMENT ON COLUMN public.profiles.notification_preferences IS 'User notification preferences matrix (JSONB)';
COMMENT ON COLUMN public.profiles.language IS 'UI language preference: ro | en';
