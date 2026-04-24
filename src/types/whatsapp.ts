/**
 * WhatsApp integration — normalized TypeScript types.
 *
 * These shapes are the contract between the UI and the DB.
 * Provider-specific payloads (Meta, 360dialog) are only touched by edge
 * functions; raw_payload on messages is forensics, never consumed in UI.
 */

import type { Database } from '@/integrations/supabase/types';

// =====================================================
// DB row aliases (authoritative)
// =====================================================

type Tables = Database['public']['Tables'];

export type WhatsAppAccountRow = Tables['whatsapp_accounts']['Row'];
export type WhatsAppPhoneNumberRow = Tables['whatsapp_phone_numbers']['Row'];
export type WhatsAppConversationRow = Tables['whatsapp_conversations']['Row'];
export type WhatsAppMessageRow = Tables['whatsapp_messages']['Row'];
export type WhatsAppTemplateRow = Tables['whatsapp_templates']['Row'];
export type WhatsAppAgentNumberAccessRow = Tables['whatsapp_agent_number_access']['Row'];
export type WhatsAppAuditLogRow = Tables['whatsapp_audit_log']['Row'];
export type WhatsAppOptinLogRow = Tables['whatsapp_optin_log']['Row'];

// =====================================================
// Literal unions (keep in sync with CHECK constraints)
// =====================================================

export type WhatsAppProvider = 'meta_cloud' | '360dialog';
export type WhatsAppAccountStatus = 'active' | 'token_expired' | 'suspended' | 'disconnected';
export type WhatsAppMessagingTier = 'tier_1k' | 'tier_10k' | 'tier_100k' | 'tier_unlimited';
export type WhatsAppAssignmentMode = 'shared' | 'dedicated';
export type WhatsAppConversationStatus = 'open' | 'closed' | 'archived';

export type WhatsAppMessageDirection = 'in' | 'out';

export type WhatsAppMessageType =
  | 'text'
  | 'image'
  | 'video'
  | 'audio'
  | 'document'
  | 'location'
  | 'contacts'
  | 'sticker'
  | 'reaction'
  | 'template'
  | 'interactive';

export type WhatsAppMessageStatus = 'pending' | 'sent' | 'delivered' | 'read' | 'failed';

export type WhatsAppTemplateCategory = 'marketing' | 'utility' | 'authentication';
export type WhatsAppTemplateStatus = 'approved' | 'pending' | 'rejected' | 'paused';
export type WhatsAppTemplateHeaderType = 'text' | 'image' | 'video' | 'document' | 'location';

export type WhatsAppAuditAction =
  | 'send'
  | 'assign'
  | 'template_use'
  | 'onboard'
  | 'disconnect'
  | 'token_rotate'
  | 'purge';

export type WhatsAppOptinSource = 'inbound_first_message' | 'manual' | 'import_history';

// =====================================================
// Status rank — maps message status to monotonic progression
// Must match whatsapp_messages_enforce_status_rank() values
// =====================================================

export const WHATSAPP_STATUS_RANK: Record<WhatsAppMessageStatus, number> = {
  pending: 0,
  sent: 1,
  delivered: 2,
  read: 3,
  failed: 4,
} as const;

// =====================================================
// Branded type for E.164 phone numbers
// =====================================================

export type E164Phone = string & { readonly __brand: 'E164Phone' };

// =====================================================
// Augmented / derived shapes
// =====================================================

export interface WhatsAppConversationWithMeta extends WhatsAppConversationRow {
  unread_count: number;
  customer_name: string | null;
  phone_display: string;
}

export interface WhatsAppTemplateButton {
  type: 'quick_reply' | 'url' | 'phone_number';
  text: string;
  url?: string;
  phone_number?: string;
}
