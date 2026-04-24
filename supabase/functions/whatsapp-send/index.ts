// WhatsApp send — calls Meta Graph API to deliver a message and records it in DB.
//
// Called by the frontend useWhatsAppMessageMutations hook. Phase 1 replaces
// the direct DB insert path with this edge function whenever the target
// account has provider='meta_cloud' and a non-placeholder token.
//
// Body shape (normalized, provider-agnostic):
//   { conversation_id, type: 'text', body_text }
//   { conversation_id, type: 'template', template_name, template_language, components?, rendered_body }
//
// Returns the inserted whatsapp_messages row on success.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = [
  'https://app.primkron.ro',
  'https://primkron.ro',
  'https://www.primkron.ro',
  'http://localhost:8080',
  'http://localhost:5173',
];

function cors(req: Request) {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
}

const STATUS_RANK: Record<string, number> = {
  pending: 0,
  sent: 1,
  delivered: 2,
  read: 3,
  failed: 4,
};

interface TextPayload {
  conversation_id: string;
  type: 'text';
  body_text: string;
}

interface TemplatePayload {
  conversation_id: string;
  type: 'template';
  template_name: string;
  template_language: string;
  rendered_body: string;
  // Optional components array for param substitution on Meta side
  components?: Array<{
    type: string;
    parameters: Array<{ type: string; text?: string }>;
  }>;
}

type SendPayload = TextPayload | TemplatePayload;

interface GraphResponse {
  messaging_product?: string;
  contacts?: Array<{ input: string; wa_id: string }>;
  messages?: Array<{ id: string; message_status?: string }>;
  error?: { message: string; code?: number; type?: string };
}

Deno.serve(async (req) => {
  const headers = cors(req);

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }

  // Caller auth (user JWT) — used for RLS-scoped reads; writes use service role
  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Missing Authorization' }), {
      status: 401,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }

  const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
  const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY');
  const SUPABASE_SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE) {
    return new Response(JSON.stringify({ error: 'Supabase env not configured' }), {
      status: 500,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }

  // User-scoped client: enforces RLS on the conversation read
  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
  });

  // Service role client: used for message insert + token decrypt (Phase 2)
  const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);

  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData?.user) {
    return new Response(JSON.stringify({ error: 'Invalid user session' }), {
      status: 401,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }
  const userId = userData.user.id;

  let payload: SendPayload;
  try {
    payload = (await req.json()) as SendPayload;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }

  if (!payload?.conversation_id || !payload?.type) {
    return new Response(JSON.stringify({ error: 'conversation_id + type required' }), {
      status: 400,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }

  // Load conversation via user client (RLS enforces access)
  const { data: conversation, error: convErr } = await userClient
    .from('whatsapp_conversations')
    .select(
      'id, phone_number_id, customer_phone_e164, customer_id, window_expires_at, deleted_at, whatsapp_phone_numbers!inner(account_id, whatsapp_accounts!inner(waba_id, provider, access_token_encrypted, status))'
    )
    .eq('id', payload.conversation_id)
    .maybeSingle();

  if (convErr) {
    return new Response(JSON.stringify({ error: convErr.message }), {
      status: 500,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }
  if (!conversation || conversation.deleted_at) {
    return new Response(JSON.stringify({ error: 'Conversation not found or access denied' }), {
      status: 404,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }

  const phoneNumberRow = Array.isArray(conversation.whatsapp_phone_numbers)
    ? conversation.whatsapp_phone_numbers[0]
    : conversation.whatsapp_phone_numbers;
  const account = Array.isArray(phoneNumberRow?.whatsapp_accounts)
    ? phoneNumberRow.whatsapp_accounts[0]
    : phoneNumberRow?.whatsapp_accounts;

  if (!account || account.status !== 'active') {
    return new Response(JSON.stringify({ error: 'WhatsApp account inactive or disconnected' }), {
      status: 403,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }

  // Window enforcement for text: reject if expired
  if (payload.type === 'text') {
    const expires = conversation.window_expires_at
      ? new Date(conversation.window_expires_at).getTime()
      : 0;
    if (!expires || expires < Date.now()) {
      return new Response(
        JSON.stringify({
          error: 'service_window_expired',
          message: 'Fereastra de 24h a expirat — trimite un template.',
        }),
        { status: 422, headers: { ...headers, 'Content-Type': 'application/json' } }
      );
    }
  }

  // Resolve access token
  // Phase 1: seed tokens are the literal "seed-token-placeholder" — fall back
  // to env-level dev token so the seed dealership can still test against Meta.
  const accessToken =
    account.access_token_encrypted === 'seed-token-placeholder'
      ? (Deno.env.get('META_WA_ACCESS_TOKEN') ?? '')
      : account.access_token_encrypted;

  if (!accessToken) {
    return new Response(JSON.stringify({ error: 'Missing WhatsApp access token' }), {
      status: 500,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }

  // Load the Meta phone_number_id (external id) — select from DB, not the join
  const { data: phoneMeta } = await serviceClient
    .from('whatsapp_phone_numbers')
    .select('phone_number_id')
    .eq('id', conversation.phone_number_id)
    .single();

  if (!phoneMeta?.phone_number_id) {
    return new Response(JSON.stringify({ error: 'Phone number ID missing' }), {
      status: 500,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }

  // Build Graph API request body
  const toE164 = conversation.customer_phone_e164.replace(/^\+/, '');

  let graphBody: Record<string, unknown>;
  if (payload.type === 'text') {
    graphBody = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toE164,
      type: 'text',
      text: { body: payload.body_text },
    };
  } else {
    graphBody = {
      messaging_product: 'whatsapp',
      to: toE164,
      type: 'template',
      template: {
        name: payload.template_name,
        language: { code: payload.template_language },
        ...(payload.components ? { components: payload.components } : {}),
      },
    };
  }

  const graphUrl = `https://graph.facebook.com/v21.0/${phoneMeta.phone_number_id}/messages`;

  let graphResp: GraphResponse;
  try {
    const r = await fetch(graphUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(graphBody),
    });
    graphResp = (await r.json()) as GraphResponse;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Meta request failed';
    return new Response(JSON.stringify({ error: msg }), {
      status: 502,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }

  if (graphResp.error) {
    return new Response(
      JSON.stringify({
        error: 'meta_api_error',
        code: graphResp.error.code,
        message: graphResp.error.message,
      }),
      { status: 502, headers: { ...headers, 'Content-Type': 'application/json' } }
    );
  }

  const messageId = graphResp.messages?.[0]?.id ?? null;
  const now = new Date().toISOString();

  // Insert message row (service role — RLS doesn't block us)
  const insertRow = {
    conversation_id: conversation.id,
    external_id: messageId,
    direction: 'out' as const,
    type: payload.type,
    body_text: payload.type === 'text' ? payload.body_text : payload.rendered_body,
    template_name: payload.type === 'template' ? payload.template_name : null,
    template_language: payload.type === 'template' ? payload.template_language : null,
    status: 'sent' as const,
    status_rank: STATUS_RANK.sent,
    sent_at: now,
    timestamp: now,
    sender_agent_id: userId,
    raw_payload: graphResp as unknown as Record<string, unknown>,
  };

  const { data: insertedMsg, error: insertErr } = await serviceClient
    .from('whatsapp_messages')
    .insert(insertRow)
    .select()
    .single();

  if (insertErr) {
    return new Response(JSON.stringify({ error: insertErr.message }), {
      status: 500,
      headers: { ...headers, 'Content-Type': 'application/json' },
    });
  }

  // Update conversation preview
  const preview =
    payload.type === 'text' ? payload.body_text : `Template: ${payload.template_name}`;
  await serviceClient
    .from('whatsapp_conversations')
    .update({
      last_message_at: now,
      last_message_preview: preview.slice(0, 200),
    })
    .eq('id', conversation.id);

  // Audit log
  await serviceClient.from('whatsapp_audit_log').insert({
    dealership_id: null, // filled by dealership lookup below
    actor_id: userId,
    action: payload.type === 'template' ? 'template_use' : 'send',
    target_table: 'whatsapp_messages',
    target_id: insertedMsg.id,
    meta: { external_id: messageId, type: payload.type },
  });

  return new Response(JSON.stringify({ message: insertedMsg }), {
    status: 200,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
});
