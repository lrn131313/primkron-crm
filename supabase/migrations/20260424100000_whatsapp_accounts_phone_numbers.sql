-- WhatsApp integration — Phase 1, step 1: accounts + phone numbers
-- Spec: docs/superpowers/specs/2026-04-24-whatsapp-integration-design.md

-- =====================================================
-- whatsapp_accounts: one row per connected WABA
-- =====================================================
CREATE TABLE public.whatsapp_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,

  waba_id TEXT NOT NULL UNIQUE,
  business_account_name TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('meta_cloud', '360dialog')) DEFAULT 'meta_cloud',

  -- encrypted via Supabase Vault in Phase 2; Phase 1 stores placeholder
  access_token_encrypted TEXT NOT NULL,
  encryption_key_id TEXT,
  token_expires_at TIMESTAMPTZ,

  messaging_tier TEXT CHECK (messaging_tier IN ('tier_1k', 'tier_10k', 'tier_100k', 'tier_unlimited')),
  messaging_limit INTEGER,

  onboarded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  coexistence_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL CHECK (status IN ('active', 'token_expired', 'suspended', 'disconnected')) DEFAULT 'active',
  disconnected_at TIMESTAMPTZ,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_whatsapp_accounts_dealership ON public.whatsapp_accounts(dealership_id);
CREATE INDEX idx_whatsapp_accounts_status ON public.whatsapp_accounts(status) WHERE status <> 'active';

CREATE TRIGGER trg_whatsapp_accounts_updated_at
  BEFORE UPDATE ON public.whatsapp_accounts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.whatsapp_accounts IS 'WhatsApp Business Account (WABA) credentials per dealership. One dealership can have multiple WABAs.';

-- =====================================================
-- whatsapp_phone_numbers: one row per phone number under a WABA
-- =====================================================
CREATE TABLE public.whatsapp_phone_numbers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.whatsapp_accounts(id) ON DELETE CASCADE,

  phone_number_id TEXT NOT NULL UNIQUE,          -- Meta phone number ID
  display_phone_number TEXT NOT NULL,            -- E.164 formatted for display
  verified_name TEXT NOT NULL,                   -- Name approved by Meta review

  assignment_mode TEXT NOT NULL CHECK (assignment_mode IN ('shared', 'dedicated')) DEFAULT 'shared',
  default_assigned_agent_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_whatsapp_phone_numbers_account ON public.whatsapp_phone_numbers(account_id);
CREATE INDEX idx_whatsapp_phone_numbers_default_agent
  ON public.whatsapp_phone_numbers(default_assigned_agent_id)
  WHERE default_assigned_agent_id IS NOT NULL;

CREATE TRIGGER trg_whatsapp_phone_numbers_updated_at
  BEFORE UPDATE ON public.whatsapp_phone_numbers
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.whatsapp_phone_numbers IS 'Phone numbers registered under a WABA. Assignment: shared = all dealership agents with access row; dedicated = only default_assigned_agent.';
