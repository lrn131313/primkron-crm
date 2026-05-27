// T2.1 — notify-template-ready edge function.
//
// Admin clicks "Notifică dealerul" on a processed upload row → this
// function fires:
//   1. Validates caller is saas_admin (RLS check via JWT).
//   2. Fetches the upload + dealership row.
//   3. Sends email via Resend to `dealerships.email`.
//   4. Updates `dealership_template_uploads.notified_at`.
//
// Env vars required (set in Supabase function secrets):
//   RESEND_API_KEY  — Resend API key for the verified primkron.ro sender.
//   RESEND_FROM     — sender email, e.g. "PrimKron <documente@primkron.ro>".
//                     Optional; defaults to documente@primkron.ro if missing.
//   APP_BASE_URL    — for the "Vezi în PrimKron" button. Defaults to
//                     "https://app.primkron.ro".
//
// If RESEND_API_KEY is not set, returns 503 with a clear admin-facing
// message — keeps the function deployable before the API key is provisioned.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = [
  'https://app.primkron.ro',
  'https://admin.primkron.ro',
  'https://primkron.ro',
  'https://www.primkron.ro',
  'http://localhost:8080',
  'http://admin.localhost:8080',
  'http://localhost:5173',
];

function getCorsHeaders(req?: Request) {
  const origin = req?.headers.get('Origin') || '';
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, baggage, sentry-trace',
  };
}

interface NotifyRequest {
  upload_id: string;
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
  appBaseUrl: string;
}): string {
  const { dealerName, documentTypeLabel, appBaseUrl } = args;
  const safeDealer = escapeHtml(dealerName);
  const safeType = escapeHtml(documentTypeLabel);
  const safeUrl = `${appBaseUrl}/setari/documente`;
  return `<!DOCTYPE html>
<html lang="ro">
<head><meta charset="UTF-8"></head>
<body style="font-family:Helvetica,Arial,sans-serif;color:#222;line-height:1.5;max-width:560px;margin:0 auto;padding:24px;">
  <p>Salut ${safeDealer},</p>
  <p>Șablonul pentru <strong>${safeType}</strong> este gata și activ în contul tău. De acum, fiecare contract de acest tip va folosi automat versiunea ta personalizată.</p>
  <p style="margin:24px 0;">
    <a href="${safeUrl}" style="background:#0f172a;color:#fff;text-decoration:none;padding:10px 20px;border-radius:6px;display:inline-block;font-weight:600;">Vezi în PrimKron</a>
  </p>
  <p>Dacă ai modificări de făcut, click <em>Solicită modificare</em> în pagina șabloanelor.</p>
  <p style="color:#666;font-size:13px;margin-top:32px;">— Echipa PrimKron</p>
</body>
</html>`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  const headers = { ...getCorsHeaders(req), 'Content-Type': 'application/json' };

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Nu ești autorizat' }), { status: 401, headers });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace('Bearer ', '');
    const { data: claims, error: claimsErr } = await userClient.auth.getUser(token);
    if (claimsErr || !claims?.user) {
      return new Response(JSON.stringify({ error: 'Token invalid' }), { status: 401, headers });
    }
    const callerId = claims.user.id;

    const admin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', callerId);
    if (!roles?.some((r: { role: string }) => r.role === 'saas_admin')) {
      return new Response(JSON.stringify({ error: 'Acces interzis' }), { status: 403, headers });
    }

    const body: NotifyRequest = await req.json();
    if (!body.upload_id) {
      return new Response(JSON.stringify({ error: 'upload_id lipsește' }), {
        status: 400,
        headers,
      });
    }

    // Fetch upload with joined dealership for email + name + bounce status.
    const { data: upload, error: uploadErr } = await admin
      .from('dealership_template_uploads')
      .select(
        'id, document_type, dealership_id, status, dealership:dealerships(company_name, email, email_status)'
      )
      .eq('id', body.upload_id)
      .single();

    if (uploadErr || !upload) {
      return new Response(JSON.stringify({ error: 'Solicitarea nu există' }), {
        status: 404,
        headers,
      });
    }

    if (upload.status !== 'processed') {
      return new Response(
        JSON.stringify({ error: 'Doar solicitările prelucrate pot fi notificate' }),
        { status: 400, headers }
      );
    }

    const dealership = (
      upload as unknown as {
        dealership: { company_name: string; email: string; email_status?: string } | null;
      }
    ).dealership;
    if (!dealership?.email) {
      return new Response(
        JSON.stringify({ error: 'Dealershipul nu are email — nu se poate trimite' }),
        { status: 400, headers }
      );
    }

    // Block sending to bounced/complained addresses — Resend will reject
    // anyway, but failing fast saves the API call + avoids confusing
    // success states. Admin can correct dealerships.email + the next
    // email.delivered event resets the status.
    if (dealership.email_status === 'bounced' || dealership.email_status === 'complained') {
      return new Response(
        JSON.stringify({
          error: `Emailul dealerului (${dealership.email}) a fost respins anterior. Verifică adresa și actualizeaz-o înainte de retrimitere.`,
          email_status: dealership.email_status,
        }),
        { status: 400, headers }
      );
    }

    // Resolve document type label — try registry first, fall back to slug.
    const { data: typeRow } = await admin
      .from('document_types')
      .select('label')
      .eq('slug', upload.document_type)
      .is('dealership_id', null)
      .maybeSingle();
    const documentTypeLabel = typeRow?.label ?? upload.document_type;

    // Send via Resend
    const resendApiKey = Deno.env.get('RESEND_API_KEY');
    if (!resendApiKey) {
      return new Response(
        JSON.stringify({
          error:
            'Resend nu este configurat. Setează RESEND_API_KEY în Supabase function secrets și redeployează.',
        }),
        { status: 503, headers }
      );
    }

    const from = Deno.env.get('RESEND_FROM') ?? 'PrimKron <documente@primkron.ro>';
    const appBaseUrl = Deno.env.get('APP_BASE_URL') ?? 'https://app.primkron.ro';

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: dealership.email,
        subject: `[PrimKron] Șablon ${documentTypeLabel} — gata`,
        html: buildEmailHtml({
          dealerName: dealership.company_name,
          documentTypeLabel,
          appBaseUrl,
        }),
      }),
    });

    if (!resendRes.ok) {
      const errBody = await resendRes.text();
      console.error('[notify-template-ready] Resend error:', resendRes.status, errBody);
      return new Response(JSON.stringify({ error: `Eroare Resend: ${resendRes.status}` }), {
        status: 502,
        headers,
      });
    }

    // Stamp notified_at
    const { error: updateErr } = await admin
      .from('dealership_template_uploads')
      .update({ notified_at: new Date().toISOString() })
      .eq('id', body.upload_id);
    if (updateErr) {
      console.error('[notify-template-ready] update notified_at failed:', updateErr.message);
      // Email already sent — return success anyway, just log the bookkeeping miss.
    }

    return new Response(JSON.stringify({ ok: true, sent_to: dealership.email }), {
      status: 200,
      headers,
    });
  } catch (e) {
    console.error('[notify-template-ready] unexpected:', e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : String(e) }), {
      status: 500,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  }
});
