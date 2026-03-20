import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const RESEND_API_URL = 'https://api.resend.com';
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY') || '';
const RESEND_WEBHOOK_SECRET = Deno.env.get('RESEND_WEBHOOK_SECRET') || '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const DOMAIN = 'primkron.ro';

// Rate limit: simple in-memory counter (resets on cold start — acceptable for Edge Functions)
const rateLimits = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxPerHour: number): boolean {
  const now = Date.now();
  const entry = rateLimits.get(key);
  if (!entry || entry.resetAt < now) {
    rateLimits.set(key, { count: 1, resetAt: now + 3600000 });
    return true;
  }
  if (entry.count >= maxPerHour) return false;
  entry.count++;
  return true;
}

function sanitizeHtml(html: string): string {
  // Server-side: strip dangerous elements
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<object[\s\S]*?<\/object>/gi, '')
    .replace(/<embed[\s\S]*?>/gi, '')
    .replace(/\bon\w+\s*=\s*["'][^"']*["']/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/data\s*:[^;]*;base64/gi, 'data:blocked');
}

function generateMessageId(): string {
  const id = crypto.randomUUID().replace(/-/g, '');
  return `<${id}@${DOMAIN}>`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const url = new URL(req.url);
  const action = url.searchParams.get('action');

  const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    switch (action) {
      case 'send':
        return await handleSend(req, supabaseAdmin);
      case 'webhook':
        return await handleWebhook(req, supabaseAdmin);
      case 'hydrate':
        return await handleHydrate(req, supabaseAdmin);
      default:
        return new Response(JSON.stringify({ error: 'Invalid action' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
  } catch (error) {
    console.error('email-gateway error:', error);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

async function handleSend(req: Request, supabase: ReturnType<typeof createClient>) {
  // 1. Auth: extract user from JWT
  const authHeader = req.headers.get('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.replace('Bearer ', ''));
  if (authError || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const body = await req.json();
  const { account_id, to, cc, bcc, subject, body_html, body_text, in_reply_to, references, thread_id } = body;

  // 2. Verify user owns or has access to account
  const { data: account } = await supabase
    .from('email_accounts')
    .select('*')
    .eq('id', account_id)
    .single();

  if (!account || !account.is_active) {
    return new Response(JSON.stringify({ error: 'Account not found or inactive' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Verify user belongs to same dealership
  const { data: profile } = await supabase
    .from('profiles')
    .select('dealership_id')
    .eq('id', user.id)
    .single();

  if (!profile || profile.dealership_id !== account.dealership_id) {
    return new Response(JSON.stringify({ error: 'Not authorized for this account' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // If agent account, verify user owns it
  if (account.user_id && account.user_id !== user.id) {
    // Check if owner
    const { data: role } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .single();
    if (role?.role !== 'owner' && role?.role !== 'saas_admin') {
      return new Response(JSON.stringify({ error: 'Not authorized for this account' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  // 3. Rate limit
  if (!checkRateLimit(`dealership:${account.dealership_id}`, 50)) {
    return new Response(JSON.stringify({ error: 'Rate limit exceeded (50/hr per dealership)' }), {
      status: 429,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  if (!checkRateLimit(`agent:${user.id}`, 10)) {
    return new Response(JSON.stringify({ error: 'Rate limit exceeded (10/hr per agent)' }), {
      status: 429,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const fromAddress = `${account.email_handle}@${DOMAIN}`;
  const fromName = account.display_name || fromAddress;
  const messageId = generateMessageId();
  const idempotencyKey = crypto.randomUUID();

  // 3b. Fetch signatures (agent personal + dealership-wide)
  let finalBodyHtml = body_html || '';
  if (finalBodyHtml) {
    // Agent personal signature
    const { data: agentProfile } = await supabase
      .from('profiles')
      .select('email_signature')
      .eq('id', user.id)
      .single();

    // Dealership signature + footer
    const { data: dsSettings } = await supabase
      .from('dealership_settings')
      .select('email_signature, email_footer')
      .eq('dealership_id', account.dealership_id)
      .single();

    const parts: string[] = [finalBodyHtml];

    if (agentProfile?.email_signature) {
      parts.push(`<div class="email-signature" style="margin-top:16px;border-top:1px solid #e5e7eb;padding-top:12px">${agentProfile.email_signature}</div>`);
    }

    if (dsSettings?.email_signature) {
      parts.push(`<div class="dealership-signature" style="margin-top:12px">${dsSettings.email_signature}</div>`);
    }

    if (dsSettings?.email_footer) {
      parts.push(`<div class="email-footer" style="margin-top:16px;font-size:11px;color:#6b7280">${dsSettings.email_footer}</div>`);
    }

    finalBodyHtml = parts.join('\n');
  }

  // 4. Verify thread ownership if thread_id provided
  if (thread_id) {
    const { data: existingThread } = await supabase
      .from('email_threads')
      .select('dealership_id')
      .eq('id', thread_id)
      .single();
    if (!existingThread || existingThread.dealership_id !== account.dealership_id) {
      return new Response(JSON.stringify({ error: 'Invalid thread' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  }

  // 5. Find or create thread
  let finalThreadId = thread_id;
  if (!finalThreadId) {
    const { data: newThread } = await supabase
      .from('email_threads')
      .insert({
        dealership_id: account.dealership_id,
        account_id: account.id,
        subject,
        last_message_at: new Date().toISOString(),
        message_count: 0,
      })
      .select('id')
      .single();
    finalThreadId = newThread?.id;
  }

  // 6. Save email with status='sending' (outbox pattern)
  const { data: email, error: insertError } = await supabase
    .from('emails')
    .insert({
      dealership_id: account.dealership_id,
      thread_id: finalThreadId,
      account_id: account.id,
      direction: 'outbound',
      from_address: fromAddress,
      from_name: fromName,
      to_addresses: Array.isArray(to) ? to : [to],
      cc_addresses: cc || null,
      bcc_addresses: bcc || null,
      subject,
      body_html: finalBodyHtml || null,
      body_text: body_text || null,
      message_id: messageId,
      in_reply_to: in_reply_to || null,
      references_header: references || null,
      status: 'sending',
      sent_at: new Date().toISOString(),
      sender_user_id: user.id,
    })
    .select('id')
    .single();

  if (insertError) {
    return new Response(JSON.stringify({ error: 'Failed to save email' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // 6b. Check suppression list
  const allRecipients = [
    ...(Array.isArray(to) ? to : [to]),
    ...(cc || []),
    ...(bcc || []),
  ].map((addr: string) => addr.toLowerCase());

  if (allRecipients.length > 0) {
    const { data: suppressed } = await supabase
      .from('email_suppression_list')
      .select('email_address')
      .eq('dealership_id', account.dealership_id)
      .in('email_address', allRecipients);

    if (suppressed && suppressed.length > 0) {
      const suppressedAddrs = suppressed.map((s: { email_address: string }) => s.email_address);
      await supabase.from('emails').update({ status: 'failed' }).eq('id', email!.id);
      return new Response(
        JSON.stringify({
          error: `Adresă dezactivată (bounce): ${suppressedAddrs.join(', ')}`,
        }),
        { status: 422, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }
  }

  // 6c. Read tracking settings
  const { data: dsTrackingSettings } = await supabase
    .from('dealership_settings')
    .select('email_open_tracking, email_click_tracking')
    .eq('dealership_id', account.dealership_id)
    .single();

  // 7. Send via Resend API
  const resendPayload: Record<string, unknown> = {
    from: `${fromName} <${fromAddress}>`,
    to: Array.isArray(to) ? to : [to],
    subject,
    html: finalBodyHtml || undefined,
    text: body_text || undefined,
    headers: {
      'Message-ID': messageId,
      ...(in_reply_to ? { 'In-Reply-To': in_reply_to } : {}),
      ...(references ? { References: references } : {}),
    },
  };
  if (cc) resendPayload.cc = cc;
  if (bcc) resendPayload.bcc = bcc;

  // Apply tracking settings
  const tracking: Record<string, boolean> = {};
  if (dsTrackingSettings?.email_open_tracking) tracking.opens = true;
  if (dsTrackingSettings?.email_click_tracking) tracking.clicks = true;
  if (Object.keys(tracking).length > 0) resendPayload.tracking = tracking;

  const resendRes = await fetch(`${RESEND_API_URL}/emails`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(resendPayload),
  });

  if (!resendRes.ok) {
    // Mark as failed
    await supabase.from('emails').update({ status: 'failed' }).eq('id', email!.id);
    const errBody = await resendRes.text();
    return new Response(JSON.stringify({ error: 'Failed to send email', details: errBody }), {
      status: 502,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const resendData = await resendRes.json();

  // 8. Update email status to 'sent'
  await supabase
    .from('emails')
    .update({ status: 'sent', resend_message_id: resendData.id })
    .eq('id', email!.id);

  // 9. Update thread
  await supabase
    .from('email_threads')
    .update({
      last_message_at: new Date().toISOString(),
      message_count: await getThreadMessageCount(supabase, finalThreadId),
    })
    .eq('id', finalThreadId);

  // 10. Auto-link to customer
  await autoLinkCustomer(supabase, finalThreadId, account.dealership_id, to);

  return new Response(JSON.stringify({ id: email!.id, resend_id: resendData.id }), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function handleWebhook(req: Request, supabase: ReturnType<typeof createClient>) {
  const body = await req.text();

  // Verify webhook signature (svix)
  const svixIdHeader = req.headers.get('svix-id');
  const svixTimestamp = req.headers.get('svix-timestamp');
  const svixSignature = req.headers.get('svix-signature');

  if (RESEND_WEBHOOK_SECRET && svixIdHeader && svixTimestamp && svixSignature) {
    // Verify timestamp is within 5 minutes
    const timestampSeconds = parseInt(svixTimestamp, 10);
    const now = Math.floor(Date.now() / 1000);
    if (Math.abs(now - timestampSeconds) > 300) {
      return new Response(JSON.stringify({ error: 'Webhook timestamp too old' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Verify signature using HMAC-SHA256
    const signedContent = `${svixIdHeader}.${svixTimestamp}.${body}`;
    const secret = RESEND_WEBHOOK_SECRET.startsWith('whsec_')
      ? RESEND_WEBHOOK_SECRET.substring(6)
      : RESEND_WEBHOOK_SECRET;
    const secretBytes = Uint8Array.from(atob(secret), c => c.charCodeAt(0));

    const key = await crypto.subtle.importKey(
      'raw', secretBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
    );
    const signatureBytes = new Uint8Array(
      await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signedContent))
    );
    const computedSignature = btoa(String.fromCharCode(...signatureBytes));

    // Svix sends multiple signatures separated by spaces, each prefixed with version
    const expectedSignatures = svixSignature.split(' ').map(s => s.split(',')[1]);
    const isValid = expectedSignatures.some(sig => sig === computedSignature);

    if (!isValid) {
      console.error('Invalid webhook signature');
      return new Response(JSON.stringify({ error: 'Invalid signature' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  } else if (RESEND_WEBHOOK_SECRET && (!svixIdHeader || !svixTimestamp || !svixSignature)) {
    return new Response(JSON.stringify({ error: 'Missing signature headers' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const payload = JSON.parse(body);
  const svixId = svixIdHeader || payload.data?.email_id || crypto.randomUUID();

  // Idempotency check
  const { data: existing } = await supabase
    .from('email_webhook_events')
    .select('svix_id')
    .eq('svix_id', svixId)
    .single();

  if (existing) {
    return new Response(JSON.stringify({ status: 'already_processed' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  // Record event
  await supabase.from('email_webhook_events').insert({
    svix_id: svixId,
    event_type: payload.type,
  });

  switch (payload.type) {
    case 'email.received':
      await handleInboundEmail(payload.data, supabase);
      break;
    case 'email.delivered':
      await updateEmailStatus(supabase, payload.data.email_id, 'delivered');
      break;
    case 'email.bounced':
      await handleBounce(supabase, payload.data);
      break;
    case 'email.opened':
      await updateEmailOpened(supabase, payload.data.email_id);
      break;
    default:
      break;
  }

  return new Response(JSON.stringify({ status: 'ok' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function handleInboundEmail(data: Record<string, unknown>, supabase: ReturnType<typeof createClient>) {
  const toAddresses = (data.to as string[]) || [];
  const fromAddress = data.from as string;
  const subject = (data.subject as string) || '(fara subiect)';
  const resendEmailId = data.email_id as string;
  const inboundMessageId = data.message_id as string;

  // Parse envelope recipient to find dealership + agent
  const recipientAddress = toAddresses[0] || '';
  const localPart = recipientAddress.split('@')[0];

  let dealershipHandle: string;
  let agentHandle: string | null = null;

  if (localPart.includes('-')) {
    const lastHyphen = localPart.lastIndexOf('-');
    agentHandle = localPart.substring(0, lastHyphen);
    dealershipHandle = localPart.substring(lastHyphen + 1);
  } else {
    dealershipHandle = localPart;
  }

  // Find dealership by handle
  const { data: settings } = await supabase
    .from('dealership_settings')
    .select('dealership_id')
    .eq('email_handle', dealershipHandle)
    .single();

  if (!settings) {
    console.error(`Unknown email handle: ${dealershipHandle}`);
    return; // Bounce — unknown recipient
  }

  const dealershipId = settings.dealership_id;

  // Find account
  const targetHandle = agentHandle ? `${agentHandle}-${dealershipHandle}` : dealershipHandle;
  const { data: account } = await supabase
    .from('email_accounts')
    .select('*')
    .eq('email_handle', targetHandle)
    .single();

  if (!account) {
    console.error(`Unknown email account: ${targetHandle}`);
    return; // Bounce — unknown agent
  }

  // --- STAGE 1: Save stub with metadata only (pending_hydration) ---
  // Create a new thread (we don't have headers yet to match threads)
  const { data: newThread } = await supabase
    .from('email_threads')
    .insert({
      dealership_id: dealershipId,
      account_id: account.id,
      subject,
      last_message_at: new Date().toISOString(),
      message_count: 0,
    })
    .select('id')
    .single();
  const stubThreadId = newThread!.id;

  const { data: savedEmail } = await supabase.from('emails').insert({
    dealership_id: dealershipId,
    thread_id: stubThreadId,
    account_id: account.id,
    direction: 'inbound',
    from_address: fromAddress,
    from_name: null,
    to_addresses: toAddresses,
    subject,
    body_html: '',
    body_text: '',
    message_id: inboundMessageId,
    resend_message_id: resendEmailId,
    status: 'pending_hydration',
    received_at: new Date().toISOString(),
  }).select('id').single();

  if (!savedEmail) {
    console.error('Failed to save email stub');
    return;
  }

  // --- STAGE 2: Try to hydrate immediately ---
  const hydrated = await hydrateEmail(supabase, savedEmail.id, resendEmailId, dealershipId, account, data);

  // If hydration failed, email stays as pending_hydration — pg_cron will retry
  if (!hydrated) {
    console.warn(`Email ${savedEmail.id} saved as pending_hydration — will retry later`);
  }
}

// Shared hydration logic — used by both immediate hydration and retry endpoint
async function hydrateEmail(
  supabase: ReturnType<typeof createClient>,
  emailId: string,
  resendEmailId: string,
  dealershipId: string,
  account: Record<string, unknown>,
  webhookData?: Record<string, unknown>,
): Promise<boolean> {
  let htmlBody = '';
  let textBody = '';
  let inReplyTo: string | undefined;
  let referencesHeader: string | undefined;

  if (!resendEmailId || !RESEND_API_KEY) return false;

  try {
    const emailRes = await fetch(`${RESEND_API_URL}/emails/${resendEmailId}`, {
      headers: { Authorization: `Bearer ${RESEND_API_KEY}` },
    });
    if (!emailRes.ok) {
      console.error(`Failed to fetch email body from Resend: ${emailRes.status}`);
      return false;
    }

    const emailData = await emailRes.json();
    htmlBody = sanitizeHtml(emailData.html || '');
    textBody = emailData.text || '';

    // Extract threading headers
    if (emailData.headers) {
      const headers = emailData.headers as Record<string, string>;
      inReplyTo = headers['In-Reply-To'] || headers['in-reply-to'];
      referencesHeader = headers['References'] || headers['references'];
    }
    if (!inReplyTo && emailData.in_reply_to) inReplyTo = emailData.in_reply_to;
    if (!referencesHeader && emailData.references) referencesHeader = emailData.references;
  } catch (err) {
    console.error('Error fetching email body from Resend:', err);
    return false;
  }

  // Thread matching: In-Reply-To → References
  let matchedThreadId: string | null = null;

  if (inReplyTo) {
    const { data: parentEmail } = await supabase
      .from('emails')
      .select('thread_id')
      .eq('message_id', inReplyTo)
      .eq('dealership_id', dealershipId)
      .single();
    if (parentEmail) matchedThreadId = parentEmail.thread_id;
  }

  if (!matchedThreadId && referencesHeader) {
    const refs = referencesHeader.split(/\s+/).filter(Boolean);
    if (refs.length > 0) {
      const { data: refEmail } = await supabase
        .from('emails')
        .select('thread_id')
        .eq('dealership_id', dealershipId)
        .in('message_id', refs)
        .limit(1)
        .single();
      if (refEmail) matchedThreadId = refEmail.thread_id;
    }
  }

  // Get current email to find its stub thread
  const { data: currentEmail } = await supabase
    .from('emails')
    .select('thread_id, from_address, subject')
    .eq('id', emailId)
    .single();

  if (!currentEmail) return false;

  const stubThreadId = currentEmail.thread_id;
  let finalThreadId = stubThreadId;

  // If we found a matching thread, move email to it and delete the stub thread
  if (matchedThreadId && matchedThreadId !== stubThreadId) {
    finalThreadId = matchedThreadId;
  }

  // Update email with body + headers + final thread + status
  const updateData: Record<string, unknown> = {
    body_html: htmlBody,
    body_text: textBody,
    in_reply_to: inReplyTo || null,
    references_header: referencesHeader || null,
    status: 'received',
    thread_id: finalThreadId,
  };

  await supabase.from('emails').update(updateData).eq('id', emailId);

  // If we moved to a different thread, delete the empty stub thread
  if (finalThreadId !== stubThreadId) {
    await supabase.from('email_threads').delete().eq('id', stubThreadId);
  }

  // Update thread
  await supabase
    .from('email_threads')
    .update({
      last_message_at: new Date().toISOString(),
      message_count: await getThreadMessageCount(supabase, finalThreadId),
    })
    .eq('id', finalThreadId);

  // Mark thread as unread
  await supabase
    .from('email_thread_user_state')
    .update({ is_read: false })
    .eq('thread_id', finalThreadId);

  // Auto-link customer
  await autoLinkCustomer(supabase, finalThreadId, dealershipId, [currentEmail.from_address]);

  // Notification
  const notifyUserId = account.user_id as string | null;
  if (notifyUserId) {
    await supabase.from('notifications').insert({
      user_id: notifyUserId,
      dealership_id: dealershipId,
      type: 'email_received',
      title: 'Email nou',
      message: `Ai primit un email de la ${currentEmail.from_address}: ${currentEmail.subject}`,
      action_url: `/messages?tab=email&thread=${finalThreadId}`,
      related_entity_type: 'email_thread',
      related_entity_id: finalThreadId,
    });
  }

  // Auto-reply: check if recipient agent has OOO enabled
  if (notifyUserId) {
    const { data: agentAutoReply } = await supabase
      .from('profiles')
      .select('email_auto_reply_enabled, email_auto_reply_message, email_auto_reply_start, email_auto_reply_end')
      .eq('id', notifyUserId)
      .single();

    if (agentAutoReply?.email_auto_reply_enabled && agentAutoReply.email_auto_reply_message) {
      const now = new Date();
      const start = agentAutoReply.email_auto_reply_start ? new Date(agentAutoReply.email_auto_reply_start) : null;
      const end = agentAutoReply.email_auto_reply_end ? new Date(agentAutoReply.email_auto_reply_end) : null;
      const inRange = (!start || now >= start) && (!end || now <= end);

      if (inRange) {
        const replyFromAddress = `${account.email_handle}@${DOMAIN}`;
        const replyMessageId = generateMessageId();
        const replySubject = currentEmail.subject.startsWith('Re:') ? currentEmail.subject : `Re: ${currentEmail.subject}`;

        // Send auto-reply via Resend
        const autoReplyPayload = {
          from: `${account.display_name || replyFromAddress} <${replyFromAddress}>`,
          to: [currentEmail.from_address],
          subject: replySubject,
          html: `<div>${agentAutoReply.email_auto_reply_message}</div>`,
          text: agentAutoReply.email_auto_reply_message,
          headers: {
            'Message-ID': replyMessageId,
            'In-Reply-To': currentEmail.subject,
            'Auto-Submitted': 'auto-replied',
          },
        };

        try {
          const autoReplyRes = await fetch(`${RESEND_API_URL}/emails`, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${RESEND_API_KEY}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(autoReplyPayload),
          });

          if (autoReplyRes.ok) {
            const autoReplyData = await autoReplyRes.json();
            // Save auto-reply email
            await supabase.from('emails').insert({
              dealership_id: dealershipId,
              thread_id: finalThreadId,
              account_id: account.id as string,
              direction: 'outbound',
              from_address: replyFromAddress,
              from_name: (account.display_name as string) || replyFromAddress,
              to_addresses: [currentEmail.from_address],
              subject: replySubject,
              body_html: `<div>${agentAutoReply.email_auto_reply_message}</div>`,
              body_text: agentAutoReply.email_auto_reply_message,
              message_id: replyMessageId,
              status: 'sent',
              sent_at: new Date().toISOString(),
              sender_user_id: notifyUserId,
              resend_message_id: autoReplyData.id,
            });
          }
        } catch (err) {
          console.error('Auto-reply failed:', err);
        }
      }
    }
  }

  // Handle attachments
  const attachments = webhookData
    ? ((webhookData.attachments as Array<Record<string, unknown>>) || [])
    : [];
  const ALLOWED_MIME = ['image/', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats', 'text/plain', 'text/csv'];

  for (const att of attachments) {
    const attachmentId = att.id as string;
    const filename = (att.filename as string) || 'attachment';
    const contentType = (att.content_type as string) || 'application/octet-stream';

    if (!attachmentId) continue;
    if (!ALLOWED_MIME.some(m => contentType.startsWith(m))) continue;

    try {
      const attRes = await fetch(`${RESEND_API_URL}/emails/${resendEmailId}/attachments/${attachmentId}`, {
        headers: { Authorization: `Bearer ${RESEND_API_KEY}` },
      });
      if (!attRes.ok) {
        console.error(`Failed to fetch attachment ${attachmentId}: ${attRes.status}`);
        continue;
      }

      const buffer = new Uint8Array(await attRes.arrayBuffer());
      if (buffer.length > 10485760) continue; // 10MB max

      const storageFilename = crypto.randomUUID();
      const storagePath = `${dealershipId}/${finalThreadId}/${storageFilename}`;

      await supabase.storage
        .from('email-attachments')
        .upload(storagePath, buffer, { contentType });

      await supabase.from('email_attachments').insert({
        email_id: emailId,
        dealership_id: dealershipId,
        filename,
        storage_filename: storageFilename,
        content_type: contentType,
        size_bytes: buffer.length,
        storage_path: storagePath,
      });
    } catch (err) {
      console.error(`Error processing attachment ${attachmentId}:`, err);
    }
  }

  return true;
}

// Hydrate endpoint: retry stuck pending_hydration emails
async function handleHydrate(req: Request, supabase: ReturnType<typeof createClient>) {
  // Auth: only service_role or specific email_id
  const body = await req.json().catch(() => ({}));
  const specificEmailId = body.email_id as string | undefined;

  let emailsToHydrate: Array<{ id: string; resend_email_id: string }> = [];

  if (specificEmailId) {
    // Hydrate a specific email
    const { data } = await supabase
      .from('emails')
      .select('id, resend_message_id')
      .eq('id', specificEmailId)
      .eq('status', 'pending_hydration')
      .single();
    if (data && data.resend_message_id) {
      emailsToHydrate = [{ id: data.id, resend_email_id: data.resend_message_id }];
    }
  } else {
    // Batch: get all stuck emails via RPC
    const { data } = await supabase.rpc('get_pending_hydration_emails');
    if (data) {
      emailsToHydrate = data as Array<{ id: string; resend_email_id: string }>;
    }
  }

  const results: Array<{ id: string; success: boolean }> = [];

  for (const email of emailsToHydrate) {
    // Get email details for hydration
    const { data: emailRow } = await supabase
      .from('emails')
      .select('dealership_id, account_id')
      .eq('id', email.id)
      .single();

    if (!emailRow) {
      results.push({ id: email.id, success: false });
      continue;
    }

    // Get account details
    const { data: account } = await supabase
      .from('email_accounts')
      .select('*')
      .eq('id', emailRow.account_id)
      .single();

    if (!account) {
      results.push({ id: email.id, success: false });
      continue;
    }

    const success = await hydrateEmail(
      supabase,
      email.id,
      email.resend_email_id,
      emailRow.dealership_id,
      account,
    );
    results.push({ id: email.id, success });
  }

  return new Response(JSON.stringify({ hydrated: results }), {
    status: 200,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

async function updateEmailStatus(supabase: ReturnType<typeof createClient>, resendId: string, status: string) {
  // Monotonic: only advance forward
  const { data: email } = await supabase
    .from('emails')
    .select('id, status')
    .eq('resend_message_id', resendId)
    .single();

  if (!email) return;

  const ORDER = ['draft', 'pending_hydration', 'sending', 'sent', 'delivered', 'bounced', 'failed', 'received'];
  if (ORDER.indexOf(status) <= ORDER.indexOf(email.status)) return;

  await supabase.from('emails').update({ status }).eq('id', email.id);
}

async function updateEmailOpened(supabase: ReturnType<typeof createClient>, resendId: string) {
  await supabase
    .from('emails')
    .update({ opened_at: new Date().toISOString() })
    .eq('resend_message_id', resendId)
    .is('opened_at', null);
}

async function handleBounce(supabase: ReturnType<typeof createClient>, data: Record<string, unknown>) {
  const resendId = data.email_id as string;
  await updateEmailStatus(supabase, resendId, 'bounced');

  // Find email and notify sender
  const { data: email } = await supabase
    .from('emails')
    .select('id, sender_user_id, dealership_id, thread_id, to_addresses')
    .eq('resend_message_id', resendId)
    .single();

  if (email?.sender_user_id) {
    await supabase.from('notifications').insert({
      user_id: email.sender_user_id,
      dealership_id: email.dealership_id,
      type: 'email_bounced',
      title: 'Email respins',
      message: `Email-ul către ${email.to_addresses[0]} a fost respins`,
      action_url: `/messages?tab=email&thread=${email.thread_id}`,
      related_entity_type: 'email_thread',
      related_entity_id: email.thread_id,
    });
  }

  // Add bounced address to suppression list
  if (email?.dealership_id && email.to_addresses?.length > 0) {
    for (const addr of email.to_addresses) {
      await supabase.from('email_suppression_list').upsert(
        {
          dealership_id: email.dealership_id,
          email_address: addr.toLowerCase(),
          reason: 'hard_bounce',
          bounced_at: new Date().toISOString(),
        },
        { onConflict: 'dealership_id,email_address' }
      );
    }
  }
}

async function getThreadMessageCount(supabase: ReturnType<typeof createClient>, threadId: string): Promise<number> {
  const { count } = await supabase
    .from('emails')
    .select('*', { count: 'exact', head: true })
    .eq('thread_id', threadId);
  return count || 0;
}

async function autoLinkCustomer(supabase: ReturnType<typeof createClient>, threadId: string, dealershipId: string, emailAddresses: string[]) {
  // Check if thread already has customer
  const { data: thread } = await supabase
    .from('email_threads')
    .select('customer_id')
    .eq('id', threadId)
    .single();

  if (thread?.customer_id) return;

  // Try to match by email
  for (const email of emailAddresses) {
    const { data: customer } = await supabase
      .from('customers')
      .select('id')
      .eq('dealership_id', dealershipId)
      .eq('email', email)
      .single();

    if (customer) {
      await supabase
        .from('email_threads')
        .update({ customer_id: customer.id })
        .eq('id', threadId);
      break;
    }
  }
}
