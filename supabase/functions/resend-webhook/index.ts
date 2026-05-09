// Resend bounce webhook handler.
//
// Resend posts events to this endpoint whenever an email's lifecycle
// changes. We care about three: bounced, complained, delivered. The
// rest (sent, opened, clicked) are ignored — useful for analytics, not
// our concern here.
//
// Flow:
//   email.bounced   → mark dealership.email_status='bounced'
//   email.complained→ mark dealership.email_status='complained'
//   email.delivered → reset dealership.email_status='valid' (a previous
//                     bounce was a transient issue and the dealer's
//                     mailbox is healthy again)
//
// Auth: Resend signs the webhook payload via Svix; we verify the
// `svix-signature` header against `RESEND_WEBHOOK_SECRET`. Without the
// secret configured the function rejects every request — fail-closed.
//
// Env vars (set in Supabase function secrets):
//   RESEND_WEBHOOK_SECRET — Svix-style secret from Resend dashboard.
//                          Format: "whsec_<base64>". Required.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { Webhook } from 'https://esm.sh/svix@1.39.0';

interface ResendEvent {
  type: 'email.bounced' | 'email.complained' | 'email.delivered' | string;
  data: {
    email_id: string;
    to: string[] | string;
    bounce?: { type?: string; subType?: string };
    [key: string]: unknown;
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok');
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const secret = Deno.env.get('RESEND_WEBHOOK_SECRET');
    if (!secret) {
      console.error('[resend-webhook] RESEND_WEBHOOK_SECRET not configured');
      return new Response(JSON.stringify({ error: 'Webhook secret not configured' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Svix signature verification — read raw body, verify, then parse.
    const rawBody = await req.text();
    const svixId = req.headers.get('svix-id');
    const svixTimestamp = req.headers.get('svix-timestamp');
    const svixSignature = req.headers.get('svix-signature');
    if (!svixId || !svixTimestamp || !svixSignature) {
      return new Response(JSON.stringify({ error: 'Missing Svix headers' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    let event: ResendEvent;
    try {
      const wh = new Webhook(secret);
      event = wh.verify(rawBody, {
        'svix-id': svixId,
        'svix-timestamp': svixTimestamp,
        'svix-signature': svixSignature,
      }) as ResendEvent;
    } catch (e) {
      console.warn('[resend-webhook] signature verification failed:', e);
      return new Response(JSON.stringify({ error: 'Invalid signature' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Resolve the recipient address — the `to` field is either string or array.
    const toAddr = Array.isArray(event.data.to) ? event.data.to[0] : event.data.to;
    if (!toAddr) {
      return new Response(JSON.stringify({ ok: true, skipped: 'no recipient' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    let newStatus: 'valid' | 'bounced' | 'complained' | null = null;
    let reason: string | null = null;

    switch (event.type) {
      case 'email.bounced':
        newStatus = 'bounced';
        reason = event.data.bounce?.subType ?? event.data.bounce?.type ?? 'bounced';
        break;
      case 'email.complained':
        newStatus = 'complained';
        reason = 'spam complaint';
        break;
      case 'email.delivered':
        // Reset only if the dealership was previously flagged — avoids
        // unnecessary writes on every successful send.
        newStatus = 'valid';
        reason = null;
        break;
      default:
        // sent / opened / clicked / etc. — not our concern.
        return new Response(JSON.stringify({ ok: true, ignored: event.type }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Match dealership by email. Multiple dealerships could share an email
    // in theory; we update all matches.
    const updatePayload: Record<string, unknown> = {
      email_status: newStatus,
      email_status_at: new Date().toISOString(),
      email_status_reason: reason,
    };

    // For 'valid' (delivered) — only reset if previously flagged. Avoids
    // bumping the timestamp on every routine email.
    let query = admin.from('dealerships').update(updatePayload).eq('email', toAddr.toLowerCase());

    if (newStatus === 'valid') {
      query = query.in('email_status', ['bounced', 'complained']);
    }

    const { error: updateErr } = await query;
    if (updateErr) {
      console.error('[resend-webhook] update failed:', updateErr.message);
      return new Response(JSON.stringify({ error: updateErr.message }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ ok: true, status: newStatus, to: toAddr }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('[resend-webhook] unexpected:', e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
