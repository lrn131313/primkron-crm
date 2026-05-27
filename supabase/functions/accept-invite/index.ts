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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  const headers = { ...getCorsHeaders(req), 'Content-Type': 'application/json' };

  try {
    // 1. Validate authorization — the invited user must be authenticated
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Nu ești autorizat' }), { status: 401, headers });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Verify the JWT to get the caller's identity
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace('Bearer ', '');
    const { data: claims, error: claimsErr } = await userClient.auth.getUser(token);
    if (claimsErr || !claims?.user) {
      return new Response(JSON.stringify({ error: 'Token invalid' }), { status: 401, headers });
    }

    const userId = claims.user.id;
    const userEmail = claims.user.email;

    // Admin client for privileged operations
    const admin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 2. Find invite for this user — two separate queries to avoid PostgREST injection via .or()
    const [byUserId, byEmail] = await Promise.all([
      admin
        .from('admin_invites')
        .select('id, email, user_id, dealership_id, status')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin
        .from('admin_invites')
        .select('id, email, user_id, dealership_id, status')
        .eq('email', userEmail!)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const inviteErr = byUserId.error || byEmail.error;
    if (inviteErr) {
      console.error('Invite lookup error:', inviteErr);
      return new Response(JSON.stringify({ error: 'Eroare la căutarea invitației' }), {
        status: 500,
        headers,
      });
    }

    // Prefer user_id match over email match
    const invite = byUserId.data || byEmail.data;

    if (!invite) {
      // No invite at all — non-invited user (normal login)
      return new Response(JSON.stringify({ success: true, no_invite: true }), { headers });
    }

    // Idempotency: if invite already accepted, return success without side effects
    if (invite.status === 'accepted') {
      return new Response(
        JSON.stringify({
          success: true,
          already_accepted: true,
          dealership_id: invite.dealership_id,
          invite_id: invite.id,
        }),
        { headers }
      );
    }

    // Only process pending invites
    if (invite.status !== 'pending') {
      return new Response(JSON.stringify({ error: 'Invitația nu este în stare validă' }), {
        status: 400,
        headers,
      });
    }

    const dealershipId = invite.dealership_id;

    // 3. Activate dealership (pending → active)
    if (dealershipId) {
      const { error: dealershipErr } = await admin
        .from('dealerships')
        .update({ status: 'active', is_active: true })
        .eq('id', dealershipId)
        .eq('status', 'pending');

      if (dealershipErr) {
        console.error('Dealership activation error:', dealershipErr);
        return new Response(JSON.stringify({ error: 'Eroare la activarea dealership-ului' }), {
          status: 500,
          headers,
        });
      }
    }

    // 4. Mark invite as accepted (with TOCTOU guard: re-check status=pending)
    const { data: acceptedInvite, error: acceptErr } = await admin
      .from('admin_invites')
      .update({
        status: 'accepted',
        accepted_at: new Date().toISOString(),
        user_id: userId,
      })
      .eq('id', invite.id)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle();

    if (acceptErr) {
      console.error('Invite accept error:', acceptErr);
      return new Response(JSON.stringify({ error: 'Eroare la acceptarea invitației' }), {
        status: 500,
        headers,
      });
    }

    // If no row was updated, another request already accepted it (race condition)
    if (!acceptedInvite) {
      return new Response(
        JSON.stringify({ success: true, already_accepted: true, dealership_id: dealershipId }),
        { headers }
      );
    }

    // 5. Ensure profile is linked to dealership
    if (dealershipId) {
      const { error: profileErr } = await admin
        .from('profiles')
        .update({ dealership_id: dealershipId })
        .eq('id', userId)
        .is('dealership_id', null);

      if (profileErr) {
        console.error('Profile linking error:', profileErr);
        // Non-fatal: profile might already be linked
      }
    }

    // 6. Audit log
    await admin.from('admin_audit_log').insert({
      admin_id: userId,
      action: 'accept_invite',
      entity_type: 'invite',
      entity_id: invite.id,
      entity_name: userEmail,
      details: {
        dealership_id: dealershipId,
      },
    });

    return new Response(
      JSON.stringify({
        success: true,
        dealership_id: dealershipId,
        invite_id: invite.id,
      }),
      { headers }
    );
  } catch (err) {
    console.error('Accept invite error:', err);
    return new Response(JSON.stringify({ error: 'Eroare internă' }), { status: 500, headers });
  }
});
