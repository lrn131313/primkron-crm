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
    // 1. Validate authorization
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

    // 2. Check caller is saas_admin
    const { data: roles } = await admin.from('user_roles').select('role').eq('user_id', callerId);
    if (!roles?.some((r: { role: string }) => r.role === 'saas_admin')) {
      return new Response(JSON.stringify({ error: 'Acces interzis' }), { status: 403, headers });
    }

    // 3. Parse request
    const body = await req.json();
    const inviteId = body.invite_id;
    if (!inviteId) {
      return new Response(JSON.stringify({ error: 'invite_id obligatoriu' }), {
        status: 400,
        headers,
      });
    }

    // 4. Get invite details
    const { data: invite, error: fetchErr } = await admin
      .from('admin_invites')
      .select('id, email, user_id, dealership_id, status')
      .eq('id', inviteId)
      .single();

    if (fetchErr || !invite) {
      return new Response(JSON.stringify({ error: 'Invitație negăsită' }), {
        status: 404,
        headers,
      });
    }

    // Don't delete accepted invites that have active dealerships
    if (invite.status === 'accepted') {
      // Check if dealership is active (owner completed onboarding)
      if (invite.dealership_id) {
        const { data: dealership } = await admin
          .from('dealerships')
          .select('status')
          .eq('id', invite.dealership_id)
          .single();

        if (dealership?.status === 'active') {
          return new Response(
            JSON.stringify({ error: 'Nu poți șterge o invitație acceptată cu dealership activ' }),
            { status: 409, headers }
          );
        }
      }
    }

    // 5. Cleanup entities (reverse order of creation)
    const dealershipId = invite.dealership_id;
    const userId = invite.user_id;

    // 5a. Delete onboarding_progress
    if (dealershipId) {
      await admin.from('onboarding_progress').delete().eq('dealership_id', dealershipId);
    }

    // 5b. Delete user_roles
    if (userId) {
      await admin.from('user_roles').delete().eq('user_id', userId);
    }

    // 5c. Delete profile
    if (userId) {
      await admin.from('profiles').delete().eq('id', userId);
    }

    // 5d. Delete dealership (only if pending)
    if (dealershipId) {
      await admin.from('dealerships').delete().eq('id', dealershipId).eq('status', 'pending');
    }

    // 5e. Delete auth user
    let authUserId = userId;

    // If user_id not linked on invite, look up by email
    if (!authUserId) {
      const {
        data: { users },
      } = await admin.auth.admin.listUsers({ filter: invite.email });
      const match = users?.find((u: { email?: string }) => u.email === invite.email);
      if (match) authUserId = match.id;
    }

    if (authUserId) {
      // Also clean up roles/profile if they weren't linked to invite
      if (!userId) {
        await admin.from('user_roles').delete().eq('user_id', authUserId);
        await admin.from('profiles').delete().eq('id', authUserId);
      }
      const { error: authDeleteErr } = await admin.auth.admin.deleteUser(authUserId);
      if (authDeleteErr) {
        console.error('Auth user delete error:', authDeleteErr);
      }
    }

    // 5f. Delete the invite itself
    await admin.from('admin_invites').delete().eq('id', inviteId);

    // 6. Audit log
    await admin.from('admin_audit_log').insert({
      admin_id: callerId,
      action: 'delete_invite',
      entity_type: 'invite',
      entity_id: inviteId,
      entity_name: invite.email,
      details: {
        dealership_id: dealershipId,
        user_id: userId,
      },
    });

    return new Response(JSON.stringify({ success: true }), { headers });
  } catch (err) {
    console.error('Delete invite error:', err);
    return new Response(JSON.stringify({ error: 'Eroare internă' }), { status: 500, headers });
  }
});
