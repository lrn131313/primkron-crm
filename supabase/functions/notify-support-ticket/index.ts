// notify-support-ticket edge function.
//
// Called via a Postgres AFTER INSERT trigger on `public.support_tickets`
// (supabase_functions.http_request — same machinery as the dashboard
// "Database Webhooks" feature). Sends an admin alert email so the SaaS
// team knows a dealer has opened a support ticket.
//
// Auth: Database Webhooks send an unauthenticated POST. We validate the
// shared secret header `x-webhook-secret` against WEBHOOK_SECRET when it
// is set (it is, on prod — the trigger reuses the same secret as
// notify-template-upload). When unset, we allow (dev compat).
//
// Env vars (Supabase function secrets):
//   RESEND_API_KEY    — Resend API key.
//   RESEND_FROM       — sender. Defaults to "PrimKron <documente@primkron.ro>".
//   ADMIN_EMAIL       — recipient. Defaults to stanoiloren20@gmail.com.
//   ADMIN_BASE_URL    — admin app origin for the deep link. Defaults to
//                       "https://admin.primkron.ro".
//   WEBHOOK_SECRET    — optional shared secret (validated when set).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface WebhookPayload {
  type?: 'INSERT' | 'UPDATE' | 'DELETE';
  record?: { id: string };
  // Manual invocation fallback
  ticket_id?: string;
}

const CATEGORY_LABEL: Record<string, string> = {
  bug: 'Eroare',
  question: 'Întrebare',
  feature: 'Cerere funcție',
  billing: 'Facturare',
  other: 'Altele',
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildEmailHtml(args: {
  dealerName: string;
  authorName: string;
  authorEmail: string;
  categoryLabel: string;
  subject: string;
  message: string;
  ticketUrl: string;
}): string {
  const { dealerName, authorName, authorEmail, categoryLabel, subject, message, ticketUrl } = args;
  return `<!DOCTYPE html>
<html lang="ro">
<head><meta charset="UTF-8"></head>
<body style="font-family:Helvetica,Arial,sans-serif;color:#222;line-height:1.5;max-width:560px;margin:0 auto;padding:24px;">
  <p><strong>${escapeHtml(dealerName)}</strong> a trimis o solicitare de suport.</p>
  <p style="margin:4px 0;color:#555;">De la: ${escapeHtml(authorName)} &lt;${escapeHtml(authorEmail)}&gt;</p>
  <p style="margin:4px 0;color:#555;">Categorie: <strong>${escapeHtml(categoryLabel)}</strong></p>
  <p style="margin-top:16px;"><strong>Subiect:</strong> ${escapeHtml(subject)}</p>
  <blockquote style="border-left:3px solid #d1d5db;padding:8px 12px;margin:8px 0;color:#444;background:#f9fafb;white-space:pre-wrap;">${escapeHtml(message)}</blockquote>
  <p style="margin:24px 0;">
    <a href="${ticketUrl}" style="background:#0f172a;color:#fff;text-decoration:none;padding:10px 20px;border-radius:6px;display:inline-block;font-weight:600;">Deschide ticketul</a>
  </p>
  <p style="color:#666;font-size:13px;margin-top:32px;">— PrimKron Admin Bot</p>
</body>
</html>`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok');

  try {
    const expectedSecret = Deno.env.get('WEBHOOK_SECRET');
    if (expectedSecret) {
      const provided = req.headers.get('x-webhook-secret');
      if (provided !== expectedSecret) {
        return new Response(JSON.stringify({ error: 'Forbidden' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body: WebhookPayload = await req.json();
    const ticketId = body.record?.id ?? body.ticket_id;
    if (!ticketId) {
      return new Response(JSON.stringify({ error: 'ticket id lipsește' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Fetch full row + dealership name (the webhook payload only carries
    // the raw NEW row, not the joined dealership).
    const { data: ticket, error: ticketErr } = await admin
      .from('support_tickets')
      .select(
        'id, subject, category, message, created_by_email, created_by_name, dealership:dealerships(company_name)'
      )
      .eq('id', ticketId)
      .single();

    if (ticketErr || !ticket) {
      console.error('[notify-support-ticket] ticket not found:', ticketId, ticketErr?.message);
      return new Response(JSON.stringify({ error: 'Ticketul nu există' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const dealership = (ticket as unknown as { dealership: { company_name: string } | null })
      .dealership;
    const dealerName = dealership?.company_name ?? 'Dealer necunoscut';
    const categoryLabel = CATEGORY_LABEL[ticket.category] ?? ticket.category;

    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    if (!resendApiKey) {
      console.warn(
        '[notify-support-ticket] RESEND_API_KEY not set — skipping email (returning 200 to avoid trigger retry storms)'
      );
      return new Response(
        JSON.stringify({ ok: false, skipped: true, reason: 'RESEND_API_KEY not configured' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const from = Deno.env.get('RESEND_FROM') ?? 'PrimKron <documente@primkron.ro>';
    const adminEmail = Deno.env.get('ADMIN_EMAIL') ?? 'stanoiloren20@gmail.com';
    const adminBaseUrl = Deno.env.get('ADMIN_BASE_URL') ?? 'https://admin.primkron.ro';
    const ticketUrl = `${adminBaseUrl}/administrare/suport/${ticket.id}`;

    const subject = `[PrimKron] Suport: ${dealerName} — ${ticket.subject}`;

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: adminEmail,
        subject,
        html: buildEmailHtml({
          dealerName,
          authorName: ticket.created_by_name ?? '—',
          authorEmail: ticket.created_by_email ?? '—',
          categoryLabel,
          subject: ticket.subject,
          message: ticket.message,
          ticketUrl,
        }),
      }),
    });

    if (!resendRes.ok) {
      const errBody = await resendRes.text();
      console.error('[notify-support-ticket] Resend error:', resendRes.status, errBody);
      return new Response(JSON.stringify({ error: `Eroare Resend: ${resendRes.status}` }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ ok: true, sent_to: adminEmail }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (e) {
    console.error('[notify-support-ticket] unexpected:', e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
