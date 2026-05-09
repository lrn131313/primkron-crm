// T2.1 — notify-template-upload edge function.
//
// Called via Supabase Database Webhook on INSERT into
// `dealership_template_uploads`. Sends an admin alert email so the
// SaaS team knows a dealer has submitted a template (or modification
// request).
//
// This function does NOT require auth — Database Webhooks send a
// signed payload. We accept any caller and validate the shared secret
// header `x-webhook-secret` if WEBHOOK_SECRET is set; otherwise allow
// (compat: dev environments without the secret configured).
//
// Env vars required (set in Supabase function secrets):
//   RESEND_API_KEY    — Resend API key.
//   RESEND_FROM       — sender email. Defaults to documente@primkron.ro.
//   ADMIN_EMAIL       — recipient. Defaults to stanoiloren20@gmail.com.
//   APP_BASE_URL      — for the admin queue link. Defaults to
//                       "https://app.primkron.ro".
//   WEBHOOK_SECRET    — optional shared secret. When set, requests
//                       without a matching `x-webhook-secret` header
//                       are rejected.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface WebhookPayload {
  type?: 'INSERT' | 'UPDATE' | 'DELETE';
  // Database Webhook standard format
  record?: {
    id: string;
    document_type: string;
    dealership_id: string;
    is_modification_request?: boolean;
    original_filename?: string | null;
    modification_notes?: string | null;
  };
  // Manual invocation fallback
  upload_id?: string;
}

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
  documentTypeLabel: string;
  isModRequest: boolean;
  filename: string | null;
  notes: string | null;
  adminQueueUrl: string;
}): string {
  const { dealerName, documentTypeLabel, isModRequest, filename, notes, adminQueueUrl } = args;
  const intro = isModRequest
    ? `<strong>${escapeHtml(dealerName)}</strong> a cerut o modificare la șablonul <strong>${escapeHtml(documentTypeLabel)}</strong>.`
    : `<strong>${escapeHtml(dealerName)}</strong> a încărcat un șablon nou pentru <strong>${escapeHtml(documentTypeLabel)}</strong>.`;
  const fileLine = filename
    ? `<p>Fișier: <code style="background:#f3f4f6;padding:2px 6px;border-radius:3px;">${escapeHtml(filename)}</code></p>`
    : '';
  const notesBlock = notes
    ? `<p style="margin-top:16px;"><strong>Note dealer:</strong></p>
       <blockquote style="border-left:3px solid #d1d5db;padding:8px 12px;margin:8px 0;color:#444;background:#f9fafb;white-space:pre-wrap;">${escapeHtml(notes)}</blockquote>`
    : '';
  return `<!DOCTYPE html>
<html lang="ro">
<head><meta charset="UTF-8"></head>
<body style="font-family:Helvetica,Arial,sans-serif;color:#222;line-height:1.5;max-width:560px;margin:0 auto;padding:24px;">
  <p>${intro}</p>
  ${fileLine}
  ${notesBlock}
  <p style="margin:24px 0;">
    <a href="${adminQueueUrl}" style="background:#0f172a;color:#fff;text-decoration:none;padding:10px 20px;border-radius:6px;display:inline-block;font-weight:600;">Deschide coada de procesare</a>
  </p>
  <p style="color:#666;font-size:13px;margin-top:32px;">— PrimKron Admin Bot</p>
</body>
</html>`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok');

  try {
    // Validate shared-secret header if WEBHOOK_SECRET is configured.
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
    const uploadId = body.record?.id ?? body.upload_id;
    if (!uploadId) {
      return new Response(JSON.stringify({ error: 'upload id lipsește' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Fetch full row + dealership name (the webhook payload may not
    // include the joined dealership row).
    const { data: upload, error: uploadErr } = await admin
      .from('dealership_template_uploads')
      .select(
        'id, document_type, dealership_id, is_modification_request, original_filename, modification_notes, dealership:dealerships(company_name)'
      )
      .eq('id', uploadId)
      .single();

    if (uploadErr || !upload) {
      console.error('[notify-template-upload] upload not found:', uploadId, uploadErr?.message);
      return new Response(JSON.stringify({ error: 'Solicitarea nu există' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const dealership = (upload as unknown as { dealership: { company_name: string } | null })
      .dealership;
    const dealerName = dealership?.company_name ?? 'Dealer necunoscut';

    // Resolve doc type label
    const { data: typeRow } = await admin
      .from('document_types')
      .select('label')
      .eq('slug', upload.document_type)
      .is('dealership_id', null)
      .maybeSingle();
    const documentTypeLabel = typeRow?.label ?? upload.document_type;

    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    if (!resendApiKey) {
      console.warn(
        '[notify-template-upload] RESEND_API_KEY not set — skipping email send (returning 200 to avoid trigger retry storms)'
      );
      return new Response(
        JSON.stringify({ ok: false, skipped: true, reason: 'RESEND_API_KEY not configured' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const from = Deno.env.get('RESEND_FROM') ?? 'PrimKron <documente@primkron.ro>';
    const adminEmail = Deno.env.get('ADMIN_EMAIL') ?? 'stanoiloren20@gmail.com';
    const appBaseUrl = Deno.env.get('APP_BASE_URL') ?? 'https://app.primkron.ro';
    const adminQueueUrl = `${appBaseUrl}/administrare/documente`;

    const subject = upload.is_modification_request
      ? `[PrimKron] [Modificare] ${dealerName} — ${documentTypeLabel}`
      : `[PrimKron] Nou upload: ${dealerName} — ${documentTypeLabel}`;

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
          documentTypeLabel,
          isModRequest: !!upload.is_modification_request,
          filename: upload.original_filename ?? null,
          notes: upload.modification_notes ?? null,
          adminQueueUrl,
        }),
      }),
    });

    if (!resendRes.ok) {
      const errBody = await resendRes.text();
      console.error('[notify-template-upload] Resend error:', resendRes.status, errBody);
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
    console.error('[notify-template-upload] unexpected:', e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
