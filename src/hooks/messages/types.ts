export interface TeamMessage {
  id: string;
  channel_id: string;
  sender_id: string | null;
  dealership_id: string;
  content: string;
  reply_to_id: string | null;
  attachment_url: string | null;
  attachment_type: string | null;
  attachment_name: string | null;
  attachment_size_bytes: number | null;
  created_at: string;
  updated_at: string | null;
  deleted_at: string | null;
  idempotency_key?: string | null;
  sender?: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  };
  reply_to?: {
    id: string;
    content: string;
    sender_id: string | null;
  } | null;
}

export interface SendMessageParams {
  channelId: string;
  content: string;
  replyToId?: string;
  attachmentUrl?: string;
  attachmentType?: string;
  attachmentName?: string;
  attachmentSizeBytes?: number;
  mentionUserIds?: string[];
}

export const PAGE_SIZE = 50;
