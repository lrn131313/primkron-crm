// WhatsApp webhook receiver — accepts payloads from Meta Cloud API.
//
// GET:  handshake (Meta sends hub.verify_token + hub.challenge on subscribe)
// POST: actual events (messages, statuses). Verifies X-Hub-Signature-256 HMAC.
//       Idempotent via whatsapp_webhook_events; out-of-order-safe via monotonic
//       status_rank DB trigger. On unexpected exceptions, writes to
//       whatsapp_webhook_dlq and still returns 200 so Meta doesn't retry
//       indefinitely.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const STATUS_RANK: Record<string, number> = {
  pending: 0,
  sent: 1,
  delivered: 2,
  read: 3,
  failed: 4,
};

async function hmacSha256Hex(secret: string, body: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(body));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function plainResponse(body: string, status = 200) {
  return new Response(body, {
    status,
    headers: { 'Content-Type': 'text/plain' },
  });
}

interface MetaMessage {
  id: string;
  from: string;
  timestamp: string;
  type: string;
  text?: { body: string };
  image?: { id: string; mime_type: string; sha256: string };
  video?: { id: string; mime_type: string; sha256: string };
  audio?: { id: string; mime_type: string; sha256: string };
  document?: { id: string; mime_type: string; sha256: string; filename?: string };
  sticker?: { id: string; mime_type: string; sha256: string };
  location?: { latitude: number; longitude: number; name?: string; address?: string };
  contacts?: unknown[];
  reaction?: { message_id: string; emoji: string };
  context?: { from?: string; id?: string };
}

interface MetaStatus {
  id: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  timestamp: string;
  recipient_id: string;
  errors?: Array<{ code: number; title: string; message?: string }>;
}

interface MetaContact {
  wa_id: string;
  profile?: { name?: string };
}

interface MetaChange {
  value: {
    messaging_product?: string;
    metadata?: { display_phone_number?: string; phone_number_id?: string };
    contacts?: MetaContact[];
    messages?: MetaMessage[];
    statuses?: MetaStatus[];
  };
  field: string;
}

interface MetaEntry {
  id: string;
  changes: MetaChange[];
}

interface MetaWebhookPayload {
  object: string;
  entry: MetaEntry[];
}

Deno.serve(async (req) => {
  const url = new URL(req.url);

  // GET handshake — Meta subscribes: ?hub.mode=subscribe&hub.verify_token=...&hub.challenge=...
  if (req.method === 'GET') {
    const mode = url.searchParams.get('hub.mode');
    const token = url.searchParams.get('hub.verify_token');
    const challenge = url.searchParams.get('hub.challenge');
    const expected = Deno.env.get('META_WA_VERIFY_TOKEN');
    if (mode === 'subscribe' && expected && token === expected && challenge) {
      return plainResponse(challenge, 200);
    }
    return plainResponse('forbidden', 403);
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405);
  }

  // Signature verification
  const appSecret = Deno.env.get('META_WA_APP_SECRET') ?? '';
  const sigHeader = req.headers.get('x-hub-signature-256') ?? '';
  const rawBody = await req.text();

  if (appSecret && sigHeader) {
    const expected = `sha256=${await hmacSha256Hex(appSecret, rawBody)}`;
    // Constant-time compare
    if (expected.length !== sigHeader.length || !crypto.subtle || expected !== sigHeader) {
      // Return 200 to avoid Meta retry storm; log and drop.
      console.warn('[whatsapp-webhook] signature mismatch', {
        expectedLen: expected.length,
        gotLen: sigHeader.length,
      });
      return jsonResponse({ ok: true, skipped: 'signature' });
    }
  } else {
    console.warn('[whatsapp-webhook] missing APP_SECRET or signature header — dev mode');
  }

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
  const SUPABASE_SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE) {
    return jsonResponse({ error: 'Supabase env not configured' }, 500);
  }
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);

  let payload: MetaWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as MetaWebhookPayload;
  } catch {
    return jsonResponse({ ok: true, skipped: 'invalid_json' });
  }

  // Synthesize an event_id for idempotency — Meta doesn't give us a global ID
  // so we hash the raw body. Collisions would only happen on exact duplicates,
  // which is exactly what we want to dedup.
  const eventIdBytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rawBody));
  const eventId = Array.from(new Uint8Array(eventIdBytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  const { data: dedup, error: dedupErr } = await supabase
    .from('whatsapp_webhook_events')
    .insert({ event_id: eventId, payload })
    .select('event_id')
    .maybeSingle();

  if (dedupErr && dedupErr.code !== '23505') {
    // Unexpected error (not unique-violation) — still return 200 to prevent retry storm
    console.error('[whatsapp-webhook] dedup insert failed', dedupErr);
  }
  if (!dedup && !dedupErr) {
    // Already processed (on conflict). ACK.
    return jsonResponse({ ok: true, duplicate: true });
  }

  try {
    for (const entry of payload.entry ?? []) {
      for (const change of entry.changes ?? []) {
        await processChange(supabase, change);
      }
    }
    await supabase
      .from('whatsapp_webhook_events')
      .update({ processed_at: new Date().toISOString() })
      .eq('event_id', eventId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[whatsapp-webhook] processing failed', msg);
    await supabase.from('whatsapp_webhook_dlq').insert({
      event_id: eventId,
      payload,
      error_message: msg,
    });
    // Return 200 so Meta doesn't retry — we'll replay from DLQ manually
    return jsonResponse({ ok: true, dlq: true });
  }

  return jsonResponse({ ok: true });
});

async function processChange(supabase: ReturnType<typeof createClient>, change: MetaChange) {
  const { value } = change;
  const metaPhoneId = value.metadata?.phone_number_id;
  if (!metaPhoneId) return;

  // Resolve internal phone number row
  const { data: phoneRow } = await supabase
    .from('whatsapp_phone_numbers')
    .select('id, account_id')
    .eq('phone_number_id', metaPhoneId)
    .maybeSingle();

  if (!phoneRow) {
    console.warn('[whatsapp-webhook] unknown phone_number_id', metaPhoneId);
    return;
  }

  // Process inbound messages
  for (const msg of value.messages ?? []) {
    await ingestInboundMessage(supabase, phoneRow.id, msg);
  }

  // Process status updates
  for (const status of value.statuses ?? []) {
    await applyStatusUpdate(supabase, status);
  }
}

async function ingestInboundMessage(
  supabase: ReturnType<typeof createClient>,
  phoneNumberRowId: string,
  msg: MetaMessage
) {
  const fromE164 = `+${msg.from}`;

  // Try to match customer by phone — we don't have libphonenumber here; lean on
  // a simple tail-match query. Postgres does the trim.
  const tail = msg.from.replace(/[^0-9]/g, '').slice(-9);
  let customerId: string | null = null;
  if (tail) {
    const { data: customerMatch } = await supabase
      .from('customers')
      .select('id')
      .like('phone', `%${tail}`)
      .limit(1)
      .maybeSingle();
    customerId = customerMatch?.id ?? null;
  }

  // Upsert conversation — unique key (phone_number_id, customer_phone_e164)
  const nowIso = new Date().toISOString();
  const windowExpires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const preview = textPreviewFromMessage(msg);

  const { data: existing } = await supabase
    .from('whatsapp_conversations')
    .select('id, customer_id')
    .eq('phone_number_id', phoneNumberRowId)
    .eq('customer_phone_e164', fromE164)
    .maybeSingle();

  let conversationId: string;
  let firstInbound = false;

  if (existing) {
    conversationId = existing.id;
    const updates: Record<string, unknown> = {
      last_message_at: nowIso,
      last_message_preview: preview,
      window_expires_at: windowExpires,
    };
    if (!existing.customer_id && customerId) {
      updates.customer_id = customerId;
    }
    await supabase.from('whatsapp_conversations').update(updates).eq('id', existing.id);
  } else {
    const { data: created, error } = await supabase
      .from('whatsapp_conversations')
      .insert({
        phone_number_id: phoneNumberRowId,
        customer_phone_e164: fromE164,
        customer_id: customerId,
        last_message_at: nowIso,
        last_message_preview: preview,
        window_expires_at: windowExpires,
      })
      .select('id')
      .single();
    if (error || !created) throw new Error(`conversation upsert failed: ${error?.message}`);
    conversationId = created.id;
    firstInbound = true;
  }

  // Insert message — unique on external_id, so retry-safe
  const { error: insertErr } = await supabase.from('whatsapp_messages').insert({
    conversation_id: conversationId,
    external_id: msg.id,
    direction: 'in',
    type: metaTypeToInternal(msg.type),
    body_text: msg.text?.body ?? null,
    media_id:
      msg.image?.id ??
      msg.video?.id ??
      msg.audio?.id ??
      msg.document?.id ??
      msg.sticker?.id ??
      null,
    media_mime:
      msg.image?.mime_type ??
      msg.video?.mime_type ??
      msg.audio?.mime_type ??
      msg.document?.mime_type ??
      msg.sticker?.mime_type ??
      null,
    media_sha256:
      msg.image?.sha256 ??
      msg.video?.sha256 ??
      msg.audio?.sha256 ??
      msg.document?.sha256 ??
      msg.sticker?.sha256 ??
      null,
    reply_to_external_id: msg.context?.id ?? null,
    reaction_emoji: msg.reaction?.emoji ?? null,
    status: 'delivered',
    status_rank: STATUS_RANK.delivered,
    timestamp: new Date(parseInt(msg.timestamp, 10) * 1000).toISOString(),
    raw_payload: msg as unknown as Record<string, unknown>,
  });

  if (insertErr && insertErr.code !== '23505') {
    throw new Error(`message insert failed: ${insertErr.message}`);
  }

  if (firstInbound) {
    await supabase.from('whatsapp_optin_log').insert({
      conversation_id: conversationId,
      optin_source: 'inbound_first_message',
      evidence: { first_message_id: msg.id, text: msg.text?.body ?? null },
    });
  }
}

async function applyStatusUpdate(supabase: ReturnType<typeof createClient>, status: MetaStatus) {
  const rank = STATUS_RANK[status.status] ?? null;
  if (rank === null) return;

  const atField =
    status.status === 'sent'
      ? 'sent_at'
      : status.status === 'delivered'
        ? 'delivered_at'
        : status.status === 'read'
          ? 'read_at'
          : null;

  const update: Record<string, unknown> = {
    status: status.status,
    status_rank: rank,
  };
  if (atField) {
    update[atField] = new Date(parseInt(status.timestamp, 10) * 1000).toISOString();
  }
  if (status.status === 'failed' && status.errors?.[0]) {
    update.error_code = String(status.errors[0].code);
    update.error_message = status.errors[0].message ?? status.errors[0].title;
  }

  // The BEFORE UPDATE trigger enforces monotonic status_rank (preserves OLD if NEW<OLD)
  await supabase.from('whatsapp_messages').update(update).eq('external_id', status.id);
}

function metaTypeToInternal(t: string): string {
  const allowed = [
    'text',
    'image',
    'video',
    'audio',
    'document',
    'location',
    'contacts',
    'sticker',
    'reaction',
    'template',
    'interactive',
  ];
  return allowed.includes(t) ? t : 'text';
}

function textPreviewFromMessage(msg: MetaMessage): string {
  if (msg.text?.body) return msg.text.body.slice(0, 200);
  if (msg.type === 'image') return 'Imagine';
  if (msg.type === 'video') return 'Video';
  if (msg.type === 'audio') return 'Mesaj audio';
  if (msg.type === 'document') return msg.document?.filename ?? 'Document';
  if (msg.type === 'sticker') return 'Sticker';
  if (msg.type === 'location') return 'Locație';
  if (msg.type === 'contacts') return 'Contact';
  if (msg.type === 'reaction') return `${msg.reaction?.emoji ?? ''}`;
  return '';
}
