export interface EmailAccount {
  id: string;
  dealership_id: string;
  user_id: string | null;
  provider: 'resend' | 'gmail' | 'outlook';
  email_handle: string;
  display_name: string | null;
  is_active: boolean;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
}

export interface EmailThread {
  id: string;
  dealership_id: string;
  account_id: string;
  customer_id: string | null;
  subject: string;
  last_message_at: string;
  message_count: number;
  assigned_agent_id: string | null;
  created_at: string;
  // Joined data
  user_state?: EmailThreadUserState;
  last_email?: {
    from_name: string | null;
    from_address: string;
    body_text: string | null;
    direction: 'inbound' | 'outbound';
  };
  customer?: {
    first_name: string;
    last_name: string;
  } | null;
}

export interface EmailThreadUserState {
  thread_id: string;
  user_id: string;
  is_read: boolean;
  is_starred: boolean;
  is_archived: boolean;
  last_read_at: string | null;
}

export interface Email {
  id: string;
  dealership_id: string;
  thread_id: string;
  account_id: string;
  direction: 'inbound' | 'outbound';
  from_address: string;
  from_name: string | null;
  to_addresses: string[];
  cc_addresses: string[] | null;
  bcc_addresses: string[] | null;
  subject: string;
  body_html: string | null;
  body_text: string | null;
  message_id: string | null;
  resend_message_id: string | null;
  in_reply_to: string | null;
  references_header: string | null;
  status: EmailStatus;
  sent_at: string | null;
  received_at: string | null;
  opened_at: string | null;
  sender_user_id: string | null;
  created_at: string;
  attachments?: EmailAttachment[];
}

export type EmailStatus = 'draft' | 'sending' | 'sent' | 'delivered' | 'bounced' | 'failed' | 'received';

export interface EmailAttachment {
  id: string;
  email_id: string;
  filename: string;
  storage_filename: string;
  content_type: string;
  size_bytes: number;
  storage_path: string;
  created_at: string;
}

export interface EmailTemplate {
  id: string;
  dealership_id: string | null;
  name: string;
  subject: string;
  body_html: string;
  variables: string[];
  category: string;
  is_system: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export type EmailFilter = 'inbox' | 'sent' | 'drafts' | 'starred' | 'archived';

export interface ComposeEmailData {
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  body_html: string;
  body_text: string;
  account_id: string;
  in_reply_to?: string;
  references?: string;
  template_id?: string;
  attachments?: File[];
}
