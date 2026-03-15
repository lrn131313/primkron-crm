import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ANAF_TOKEN_URL = 'https://logincert.anaf.ro/anaf-oauth2/v1/token';

/**
 * ANAF OAuth2 Callback Edge Function
 *
 * Flow:
 *  1. User clicks "Conectare ANAF" in the CRM settings
 *  2. Browser redirects to ANAF authorize URL
 *  3. After authentication, ANAF redirects here with ?code=XXX
 *  4. This function exchanges the code for access_token + refresh_token
 *  5. Tokens are stored in dealership_settings
 *  6. User is redirected back to /settings#efactura
 */
serve(async (req: Request) => {
  // Only GET is expected (ANAF redirects via GET)
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      },
    });
  }

  try {
    const url = new URL(req.url);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state'); // dealership_id:user_id

    if (!code) {
      return redirectWithError('Lipsă parametru code de la ANAF');
    }

    if (!state) {
      return redirectWithError('Lipsă parametru state (sesiune invalidă)');
    }

    // Parse state — format: "dealership_id:user_id"
    const [dealershipId, userId] = state.split(':');
    if (!dealershipId || !userId) {
      return redirectWithError('Parametru state invalid');
    }

    // Use service role to write tokens (user auth is not available in redirect)
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Fetch stored client_id and client_secret from dealership_settings
    const { data: settings, error: settingsError } = await supabaseAdmin
      .from('dealership_settings')
      .select('anaf_client_id, anaf_client_secret')
      .eq('dealership_id', dealershipId)
      .single();

    if (settingsError || !settings?.anaf_client_id || !settings?.anaf_client_secret) {
      return redirectWithError('Client ID sau Client Secret lipsă. Configurează-le mai întâi.');
    }

    const siteUrl = Deno.env.get('SITE_URL') ?? 'http://localhost:8080';
    const redirectUri = `${Deno.env.get('SUPABASE_URL')}/functions/v1/anaf-oauth-callback`;

    // Exchange authorization code for tokens
    const tokenResponse = await fetch(ANAF_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: settings.anaf_client_id,
        client_secret: settings.anaf_client_secret,
        redirect_uri: redirectUri,
      }).toString(),
    });

    if (!tokenResponse.ok) {
      const errorText = await tokenResponse.text();
      console.error('ANAF token exchange failed:', errorText);
      return redirectWithError(`Eroare la schimbul de token: ${tokenResponse.status}`);
    }

    const tokenData = await tokenResponse.json();
    const { access_token, refresh_token, expires_in } = tokenData;

    if (!access_token) {
      console.error('No access_token in ANAF response:', tokenData);
      return redirectWithError('ANAF nu a returnat un access_token valid');
    }

    // Calculate expiration
    const now = new Date();
    const expiresAt = new Date(now.getTime() + (expires_in ?? 3600) * 1000);

    // Store tokens in dealership_settings
    const { error: updateError } = await supabaseAdmin
      .from('dealership_settings')
      .update({
        spv_token: access_token,
        spv_token_saved_at: now.toISOString(),
        spv_token_expires_at: expiresAt.toISOString(),
        anaf_refresh_token: refresh_token ?? null,
        anaf_token_type: 'oauth2',
      })
      .eq('dealership_id', dealershipId);

    if (updateError) {
      console.error('Failed to save tokens:', updateError);
      return redirectWithError('Eroare la salvarea token-urilor în baza de date');
    }

    // Redirect user back to settings with success
    return new Response(null, {
      status: 302,
      headers: {
        Location: `${siteUrl}/settings#efactura?oauth=success`,
      },
    });
  } catch (error) {
    console.error('OAuth callback error:', error);
    return redirectWithError('Eroare internă la procesarea callback-ului');
  }
});

function redirectWithError(message: string): Response {
  const siteUrl = Deno.env.get('SITE_URL') ?? 'http://localhost:8080';
  const encodedMessage = encodeURIComponent(message);
  return new Response(null, {
    status: 302,
    headers: {
      Location: `${siteUrl}/settings#efactura?oauth=error&message=${encodedMessage}`,
    },
  });
}
