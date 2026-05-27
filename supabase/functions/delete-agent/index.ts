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

interface DeleteAgentRequest {
  user_id: string;
}

Deno.serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    // Validate authorization
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Nu ești autorizat' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Create user client for validation
    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    // Validate JWT and get user
    const token = authHeader.replace('Bearer ', '');
    const { data: claimsData, error: claimsError } = await userClient.auth.getUser(token);

    if (claimsError || !claimsData?.user) {
      console.error('Auth error:', claimsError);
      return new Response(JSON.stringify({ error: 'Token invalid' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const callerId = claimsData.user.id;

    // Create admin client for privileged operations
    const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Check if caller is an owner or saas_admin (user may have multiple roles)
    const { data: callerRoles, error: roleError } = await adminClient
      .from('user_roles')
      .select('role')
      .eq('user_id', callerId);

    if (roleError || !callerRoles || callerRoles.length === 0) {
      console.error('Role fetch error:', roleError);
      return new Response(JSON.stringify({ error: 'Nu s-a putut verifica rolul' }), {
        status: 403,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const callerRoleNames = callerRoles.map((r) => r.role);
    const callerRole = {
      role: callerRoleNames.includes('owner')
        ? 'owner'
        : callerRoleNames.includes('saas_admin')
          ? 'saas_admin'
          : callerRoleNames[0],
    };

    if (callerRole.role !== 'owner' && callerRole.role !== 'saas_admin') {
      return new Response(JSON.stringify({ error: 'Doar proprietarii pot șterge agenți' }), {
        status: 403,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Get caller's profile
    const { data: callerProfile, error: callerProfileError } = await adminClient
      .from('profiles')
      .select('dealership_id, full_name')
      .eq('id', callerId)
      .single();

    if (callerProfileError) {
      console.error('Caller profile fetch error:', callerProfileError);
      return new Response(JSON.stringify({ error: 'Nu s-a găsit profilul utilizatorului' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Owners must have a dealership_id; saas_admin can operate without one
    if (callerRole.role === 'owner' && !callerProfile?.dealership_id) {
      return new Response(JSON.stringify({ error: 'Nu s-a găsit dealership-ul' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Parse request body
    const body: DeleteAgentRequest = await req.json();
    const { user_id: targetUserId } = body;

    if (!targetUserId) {
      return new Response(JSON.stringify({ error: 'ID utilizator obligatoriu' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Get target user's profile and role
    const { data: targetProfile, error: targetProfileError } = await adminClient
      .from('profiles')
      .select('id, dealership_id, full_name, email')
      .eq('id', targetUserId)
      .single();

    if (targetProfileError || !targetProfile) {
      console.error('Target profile fetch error:', targetProfileError);
      return new Response(JSON.stringify({ error: 'Utilizatorul nu a fost găsit' }), {
        status: 404,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Check target user's roles (user may have multiple roles)
    const { data: targetRoles, error: targetRoleError } = await adminClient
      .from('user_roles')
      .select('role')
      .eq('user_id', targetUserId);

    if (targetRoleError) {
      console.error('Target role fetch error:', targetRoleError);
      return new Response(JSON.stringify({ error: 'Nu s-a putut verifica rolul utilizatorului' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const targetRoleNames = (targetRoles || []).map((r) => r.role);

    // Prevent deleting owners or saas_admins
    if (targetRoleNames.includes('owner') || targetRoleNames.includes('saas_admin')) {
      return new Response(
        JSON.stringify({ error: 'Nu poți șterge proprietari sau administratori' }),
        { status: 403, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
      );
    }

    // Owners can only delete agents from their own dealership
    if (
      callerRole.role === 'owner' &&
      targetProfile.dealership_id !== callerProfile.dealership_id
    ) {
      return new Response(JSON.stringify({ error: 'Nu poți șterge agenți din alt dealership' }), {
        status: 403,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }
    // saas_admin can delete agents from any dealership

    // Store agent info before deletion for logging
    const agentName = targetProfile.full_name;
    const agentEmail = targetProfile.email;
    const dealershipId = targetProfile.dealership_id;

    console.log('Deleting agent:', targetUserId, agentName);

    // Delete user from auth.users (this will cascade to profiles via FK)
    const { error: deleteError } = await adminClient.auth.admin.deleteUser(targetUserId);

    if (deleteError) {
      console.error('Delete user error:', deleteError);
      return new Response(JSON.stringify({ error: `Eroare la ștergere: ${deleteError.message}` }), {
        status: 500,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Log activity
    const { error: logError } = await adminClient.from('activity_log').insert({
      dealership_id: dealershipId,
      user_id: callerId,
      user_name: callerProfile.full_name,
      action_type: 'agent_deleted',
      entity_type: 'profiles',
      entity_id: targetUserId,
      description: `Agentul ${agentName} a fost șters`,
      metadata: {
        operation: 'DELETE',
        deleted_email: agentEmail,
        deleted_name: agentName,
      },
    });

    if (logError) {
      console.warn(
        `[delete-agent] Activity log insert failed for agent_deleted (entity=${targetUserId}):`,
        logError.message || logError
      );
      // Don't fail the request if logging fails
    }

    console.log('Agent deleted successfully:', targetUserId);

    return new Response(
      JSON.stringify({
        success: true,
        message: 'Agent șters cu succes',
      }),
      { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Unexpected error:', error);
    return new Response(JSON.stringify({ error: 'Eroare internă a serverului' }), {
      status: 500,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  }
});
