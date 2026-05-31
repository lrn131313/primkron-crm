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

type PlanCode = 'basic' | 'premium' | 'enterprise';

interface InviteRequest {
  email: string;
  notes?: string;
  resend?: boolean;
  plan_code?: PlanCode;
  // Trial + plan combo: a trial on `trial_plan_code` for `trial_days`, then the
  // dealer auto-moves to `target_plan_code` (comped). All optional — the RPC
  // defaults trial_days=14 and trial_plan_code=plan_code when absent.
  trial_days?: number;
  trial_plan_code?: PlanCode;
  target_plan_code?: PlanCode;
}

const ALLOWED_PLAN_CODES = new Set<PlanCode>(['basic', 'premium', 'enterprise']);
const DEFAULT_PLAN_CODE: PlanCode = 'basic';

function normPlan(v: unknown): PlanCode | null {
  return typeof v === 'string' && ALLOWED_PLAN_CODES.has(v as PlanCode) ? (v as PlanCode) : null;
}

function normTrialDays(v: unknown): number | null {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 3650 ? v : null;
}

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
    const planCode = normPlan(body.plan_code) ?? DEFAULT_PLAN_CODE;

    // The invite row carries everything the create-on-accept RPC needs. NO
    // dealership / profile / role / subscription is created here anymore — the
    // tenant is created atomically when the user accepts (accept_dealership_invitation).
    const inviteRow = {
      email,
      invited_by: callerId,
      notes: body.notes || null,
      status: 'pending',
      plan_code: planCode,
      trial_days: normTrialDays(body.trial_days),
      trial_plan_code: normPlan(body.trial_plan_code),
      target_plan_code: normPlan(body.target_plan_code),
    };

    if (isResend) {
      // --- RESEND FLOW ---
      // Delete old pending invite
      await admin.from('admin_invites').delete().eq('email', email).eq('status', 'pending');

      // Try generating a new invite link (user may already exist in auth.users)
      const { error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
        redirectTo: `${origin}/acceptare-invitatie`,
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
          options: { redirectTo: `${origin}/acceptare-invitatie` },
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
        .insert(inviteRow)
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
        details: {
          notes: body.notes,
          plan_code: planCode,
          trial_days: inviteRow.trial_days,
          trial_plan_code: inviteRow.trial_plan_code,
          target_plan_code: inviteRow.target_plan_code,
        },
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
      .insert(inviteRow)
      .select('id')
      .single();

    if (insertErr) {
      console.error('Insert error:', insertErr);
      return new Response(JSON.stringify({ error: 'Eroare la salvarea invitației' }), {
        status: 500,
        headers,
      });
    }

    // 6. Send invite via Supabase Auth (creates the empty auth user + emails the link)
    const { data: inviteData, error: inviteErr } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${origin}/acceptare-invitatie`,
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

    // 7. Link the invited auth user to the invite (helps the accept RPC's lookup).
    //    NO dealership is created — the tenant is born when the user accepts.
    await admin.from('admin_invites').update({ user_id: inviteData.user.id }).eq('id', invite.id);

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
        trial_days: inviteRow.trial_days,
        trial_plan_code: inviteRow.trial_plan_code,
        target_plan_code: inviteRow.target_plan_code,
        invited_user_id: inviteData.user.id,
      },
    });

    return new Response(JSON.stringify({ success: true, invite_id: invite.id }), { headers });
  } catch (err) {
    console.error('Invite error:', err);
    return new Response(JSON.stringify({ error: 'Eroare internă' }), { status: 500, headers });
  }
});
