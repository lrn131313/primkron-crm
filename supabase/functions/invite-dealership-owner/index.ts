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

interface InviteRequest {
  email: string;
  notes?: string;
  resend?: boolean;
  plan_code?: 'basic' | 'premium' | 'enterprise';
}

const ALLOWED_PLAN_CODES = new Set(['basic', 'premium', 'enterprise']);
const DEFAULT_PLAN_CODE = 'basic';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  const headers = { ...getCorsHeaders(req), 'Content-Type': 'application/json' };

  try {
    // 1. Validate authorization
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Nu ești autorizat' }), { status: 401, headers });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Validate JWT
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace('Bearer ', '');
    const { data: claims, error: claimsErr } = await userClient.auth.getUser(token);
    if (claimsErr || !claims?.user) {
      return new Response(JSON.stringify({ error: 'Token invalid' }), { status: 401, headers });
    }
    const callerId = claims.user.id;

    // Admin client for privileged operations
    const admin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 2. Check caller is saas_admin
    const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', callerId);
    if (!roles?.some((r: { role: string }) => r.role === 'saas_admin')) {
      return new Response(JSON.stringify({ error: 'Acces interzis' }), { status: 403, headers });
    }

    // 3. Parse & validate
    const body: InviteRequest = await req.json();
    const email = body.email?.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return new Response(JSON.stringify({ error: 'Email invalid' }), { status: 400, headers });
    }

    const origin = req.headers.get('Origin') || 'https://app.primkron.ro';
    const isResend = body.resend === true;
    const planCode =
      body.plan_code && ALLOWED_PLAN_CODES.has(body.plan_code) ? body.plan_code : DEFAULT_PLAN_CODE;

    if (isResend) {
      // --- RESEND FLOW ---
      // Delete old pending invite
      await admin.from('admin_invites').delete().eq('email', email).eq('status', 'pending');

      // Try generating a new invite link (user may already exist in auth.users)
      const { error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
        redirectTo: `${origin}/invite-accept`,
        data: { invited: true },
      });

      // If user already exists, generate a magic link instead
      if (
        inviteErr?.message?.includes('already registered') ||
        inviteErr?.message?.includes('already been registered')
      ) {
        const { error: linkErr } = await admin.auth.admin.generateLink({
          type: 'magiclink',
          email,
          options: { redirectTo: `${origin}/invite-accept` },
        });
        if (linkErr) {
          console.error('Generate link error:', linkErr);
          return new Response(JSON.stringify({ error: 'Eroare la retrimitere' }), {
            status: 500,
            headers,
          });
        }
      } else if (inviteErr) {
        console.error('Resend invite error:', inviteErr);
        return new Response(JSON.stringify({ error: 'Eroare la retrimitere' }), {
          status: 500,
          headers,
        });
      }

      // Insert fresh invite row
      const { data: invite, error: insertErr } = await admin
        .from('admin_invites')
        .insert({
          email,
          invited_by: callerId,
          notes: body.notes || null,
          status: 'pending',
          plan_code: planCode,
        })
        .select('id')
        .single();

      if (insertErr) {
        console.error('Insert error:', insertErr);
        return new Response(JSON.stringify({ error: 'Eroare la salvare' }), {
          status: 500,
          headers,
        });
      }

      // Audit log
      await admin.from('admin_audit_log').insert({
        admin_id: callerId,
        action: 'invite_dealership_resend',
        entity_type: 'invite',
        entity_id: invite?.id,
        entity_name: email,
        details: { notes: body.notes, plan_code: planCode },
      });

      return new Response(JSON.stringify({ success: true, invite_id: invite?.id, resent: true }), {
        headers,
      });
    }

    // --- NEW INVITE FLOW ---

    // 4. Check for existing pending invite
    const { data: existing } = await admin
      .from('admin_invites')
      .select('id')
      .eq('email', email)
      .eq('status', 'pending')
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();

    if (existing) {
      return new Response(JSON.stringify({ error: 'Invitație deja trimisă pentru acest email' }), {
        status: 409,
        headers,
      });
    }

    // 5. Insert invite row FIRST (rollback if inviteUserByEmail fails)
    const { data: invite, error: insertErr } = await admin
      .from('admin_invites')
      .insert({
        email,
        invited_by: callerId,
        notes: body.notes || null,
        status: 'pending',
        plan_code: planCode,
      })
      .select('id')
      .single();

    if (insertErr) {
      console.error('Insert error:', insertErr);
      return new Response(JSON.stringify({ error: 'Eroare la salvarea invitației' }), {
        status: 500,
        headers,
      });
    }

    // 6. Send invite via Supabase Auth
    const { data: inviteData, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${origin}/invite-accept`,
      data: { invited: true },
    });

    if (inviteErr) {
      // Rollback: delete the invite row
      await admin.from('admin_invites').delete().eq('id', invite.id);

      if (
        inviteErr.message?.includes('already registered') ||
        inviteErr.message?.includes('already been registered')
      ) {
        return new Response(
          JSON.stringify({ error: 'Acest email este deja înregistrat în sistem' }),
          { status: 409, headers }
        );
      }
      console.error('Invite error:', inviteErr);
      return new Response(
        JSON.stringify({ error: `Eroare la trimiterea invitației: ${inviteErr.message}` }),
        { status: 500, headers }
      );
    }

    // 7. Create dealership + profile + role + onboarding_progress
    const invitedUserId = inviteData.user.id;

    // 7a. Create dealership (pending status, placeholder data)
    const tempCui = `TEMP_${Date.now()}`;
    const { data: dealership, error: dealershipErr } = await admin
      .from('dealerships')
      .insert({
        company_name: 'Companie nouă',
        cui: tempCui,
        email,
        status: 'pending',
        is_active: false,
        subscription_status: 'trial',
        subscription_plan: planCode,
      })
      .select('id')
      .single();

    if (dealershipErr) {
      console.error('Dealership create error:', dealershipErr);
      return new Response(
        JSON.stringify({
          success: true,
          invite_id: invite.id,
          warning:
            'Invitație trimisă, dar dealership-ul nu a fost creat automat. Contactează suportul.',
        }),
        { headers }
      );
    }

    const dealershipId = dealership.id;

    // 7b. Create profile (minimal, linked to dealership)
    const { error: profileErr } = await admin.from('profiles').insert({
      id: invitedUserId,
      email,
      full_name: email.split('@')[0],
      dealership_id: dealershipId,
      is_active: true,
    });

    if (profileErr) {
      console.error('Profile create error:', profileErr);
      // Cleanup: remove dealership
      await admin.from('dealerships').delete().eq('id', dealershipId);
    }

    // 7c. Create user_role (owner)
    if (!profileErr) {
      const { error: roleErr } = await admin.from('user_roles').insert({
        user_id: invitedUserId,
        role: 'owner',
      });
      if (roleErr) console.error('Role create error:', roleErr);
    }

    // 7d. Create onboarding_progress (all steps false)
    if (!profileErr) {
      const { error: onboardingErr } = await admin.from('onboarding_progress').insert({
        dealership_id: dealershipId,
      });
      if (onboardingErr) console.error('Onboarding progress create error:', onboardingErr);
    }

    // 7e. Create subscription (trial, 30 days) on the chosen plan
    if (!profileErr) {
      const trialEnd = new Date();
      trialEnd.setDate(trialEnd.getDate() + 30);
      const { data: plan, error: planLookupErr } = await admin
        .from('subscription_plans')
        .select('id')
        .eq('code', planCode)
        .single();

      if (planLookupErr || !plan) {
        console.error('Plan lookup error:', planLookupErr);
      } else {
        const { error: subErr } = await admin.from('subscriptions').insert({
          dealership_id: dealershipId,
          plan_id: plan.id,
          status: 'trial',
          current_period_start: new Date().toISOString(),
          current_period_end: trialEnd.toISOString(),
          trial_ends_at: trialEnd.toISOString(),
        });
        if (subErr) console.error('Subscription create error:', subErr);
      }
    }

    // 7f. Link invite to dealership (keep status 'pending' — accepted only when user sets password)
    await admin
      .from('admin_invites')
      .update({
        dealership_id: dealershipId,
        user_id: invitedUserId,
      })
      .eq('id', invite.id);

    // 8. Audit log
    await admin.from('admin_audit_log').insert({
      admin_id: callerId,
      action: 'invite_dealership',
      entity_type: 'invite',
      entity_id: invite.id,
      entity_name: email,
      details: {
        notes: body.notes,
        plan_code: planCode,
        dealership_id: dealershipId,
        invited_user_id: invitedUserId,
      },
    });

    return new Response(
      JSON.stringify({
        success: true,
        invite_id: invite.id,
        dealership_id: dealershipId,
      }),
      { headers }
    );
  } catch (err) {
    console.error('Invite error:', err);
    return new Response(JSON.stringify({ error: 'Eroare internă' }), { status: 500, headers });
  }
});
