import { encode as hexEncode } from 'https://deno.land/std@0.168.0/encoding/hex.ts';
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ANAF_AUTHORIZE_URL = 'https://logincert.anaf.ro/anaf-oauth2/v1/authorize';

const ALLOWED_ORIGINS = [
  'https://primkron.ro',
  'https://www.primkron.ro',
  'http://localhost:8080',
  'http://localhost:5173',
];

function getCorsHeaders(req: Request) {
  const origin = req.headers.get('Origin') || '';
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  };
}

/**
 * Generate HMAC-signed OAuth state.
 * State format: "dealership_id:user_id:timestamp:signature"
 */
async function generateSignedState(
  dealershipId: string,
  userId: string,
  secret: string
): Promise<string> {
  const timestamp = String(Date.now());
  const payload = `${dealershipId}:${userId}:${timestamp}`;

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  const signature = new TextDecoder().decode(hexEncode(new Uint8Array(sig)));

  return `${payload}:${signature}`;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    // Authenticate user
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Get user's dealership
    const admin = createClient(supabaseUrl, serviceRoleKey);
    const { data: profile } = await admin
      .from('profiles')
      .select('dealership_id')
      .eq('id', authData.user.id)
      .single();

    if (!profile?.dealership_id) {
      return new Response(JSON.stringify({ error: 'No dealership assigned' }), {
        status: 403,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Get client_id from dealership settings
    const { data: settings } = await admin
      .from('dealership_settings')
      .select('anaf_client_id')
      .eq('dealership_id', profile.dealership_id)
      .single();

    const body = await req.json().catch(() => ({}));
    const clientId = body.clientId || settings?.anaf_client_id;

    if (!clientId) {
      return new Response(JSON.stringify({ error: 'Client ID neconfigurat' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const redirectUri = `${supabaseUrl}/functions/v1/anaf-oauth-callback`;

    // Pre-validate client_id by fetching the authorize URL server-side
    // ANAF returns JSON {"error":"invalid_client"} for bad client_id
    const preCheckUrl = new URL(ANAF_AUTHORIZE_URL);
    preCheckUrl.searchParams.set('response_type', 'code');
    preCheckUrl.searchParams.set('client_id', clientId);
    preCheckUrl.searchParams.set('redirect_uri', redirectUri);
    preCheckUrl.searchParams.set('token_content_type', 'jwt');
    preCheckUrl.searchParams.set('state', 'precheck');

    try {
      const preCheckResp = await fetch(preCheckUrl.toString(), {
        method: 'GET',
        redirect: 'manual', // Don't follow redirects
      });

      // If ANAF returns a non-redirect response with JSON error, client_id is invalid
      if (preCheckResp.status === 200) {
        const contentType = preCheckResp.headers.get('content-type') || '';
        if (contentType.includes('application/json') || contentType.includes('text/plain')) {
          const respText = await preCheckResp.text();
          if (respText.includes('invalid_client') || respText.includes('invalid client')) {
            return new Response(
              JSON.stringify({
                error: 'Client ID invalid. Verifică credențialele din portalul ANAF.',
              }),
              {
                status: 200,
                headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
              }
            );
          }
        }
      }
    } catch {
      // Pre-check failed (network issue) — proceed anyway, let ANAF handle it
    }

    // Generate HMAC-signed state
    const hmacSecret = Deno.env.get('OAUTH_STATE_SECRET') || serviceRoleKey;
    if (!hmacSecret) {
      return new Response(JSON.stringify({ error: 'Server signing secret not configured' }), {
        status: 500,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }
    const state = await generateSignedState(profile.dealership_id, authData.user.id, hmacSecret);

    const authorizeUrl = new URL(ANAF_AUTHORIZE_URL);
    authorizeUrl.searchParams.set('response_type', 'code');
    authorizeUrl.searchParams.set('client_id', clientId);
    authorizeUrl.searchParams.set('redirect_uri', redirectUri);
    authorizeUrl.searchParams.set('token_content_type', 'jwt');
    authorizeUrl.searchParams.set('state', state);

    return new Response(JSON.stringify({ authorizeUrl: authorizeUrl.toString() }), {
      status: 200,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  }
});
