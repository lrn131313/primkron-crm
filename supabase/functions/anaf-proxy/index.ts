import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ANAF_PROD = 'https://api.anaf.ro/prod/FCTEL/rest';
const ANAF_TEST = 'https://api.anaf.ro/test/FCTEL/rest';
const ANAF_TOKEN_URL = 'https://logincert.anaf.ro/anaf-oauth2/v1/token';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Verify auth
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: req.headers.get('Authorization')! } } }
    );
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const { action, cui, xml, indexIncarcare, idDescarcare, token, testMode, dealershipId } = body;
    const baseUrl = testMode ? ANAF_TEST : ANAF_PROD;

    let result: any;

    switch (action) {
      case 'refresh_token': {
        // Refresh the OAuth2 access_token using the stored refresh_token
        if (!dealershipId) {
          return new Response(JSON.stringify({ error: 'dealershipId required' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Use service role to read/write secrets
        const supabaseAdmin = createClient(
          Deno.env.get('SUPABASE_URL') ?? '',
          Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
        );

        const { data: settings, error: settingsErr } = await supabaseAdmin
          .from('dealership_settings')
          .select('anaf_client_id, anaf_client_secret, anaf_refresh_token')
          .eq('dealership_id', dealershipId)
          .single();

        if (settingsErr || !settings) {
          return new Response(JSON.stringify({ error: 'Settings not found' }), {
            status: 404,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        if (
          !settings.anaf_refresh_token ||
          !settings.anaf_client_id ||
          !settings.anaf_client_secret
        ) {
          return new Response(
            JSON.stringify({ error: 'OAuth2 credentials incomplete. Re-authenticate with ANAF.' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        const tokenResponse = await fetch(ANAF_TOKEN_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            grant_type: 'refresh_token',
            refresh_token: settings.anaf_refresh_token,
            client_id: settings.anaf_client_id,
            client_secret: settings.anaf_client_secret,
          }).toString(),
        });

        if (!tokenResponse.ok) {
          const errText = await tokenResponse.text();
          console.error('ANAF token refresh failed:', errText);
          return new Response(JSON.stringify({ error: 'Token refresh failed', details: errText }), {
            status: 502,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        const tokenData = await tokenResponse.json();
        const { access_token, refresh_token: newRefreshToken, expires_in } = tokenData;

        const now = new Date();
        const expiresAt = new Date(now.getTime() + (expires_in ?? 3600) * 1000);

        const updatePayload: Record<string, unknown> = {
          spv_token: access_token,
          spv_token_saved_at: now.toISOString(),
          spv_token_expires_at: expiresAt.toISOString(),
        };

        // Some OAuth servers rotate refresh tokens
        if (newRefreshToken) {
          updatePayload.anaf_refresh_token = newRefreshToken;
        }

        const { error: updateErr } = await supabaseAdmin
          .from('dealership_settings')
          .update(updatePayload)
          .eq('dealership_id', dealershipId);

        if (updateErr) {
          console.error('Failed to save refreshed tokens:', updateErr);
          return new Response(JSON.stringify({ error: 'Failed to save tokens' }), {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        result = {
          success: true,
          expires_at: expiresAt.toISOString(),
        };
        break;
      }
      case 'upload': {
        const response = await fetch(`${baseUrl}/upload?standard=UBL&cif=${cui}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/xml',
            Authorization: `Bearer ${token}`,
          },
          body: xml,
        });
        result = await response.json();
        break;
      }
      case 'status': {
        const response = await fetch(`${baseUrl}/stareMesaj?id_incarcare=${indexIncarcare}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        result = await response.json();
        break;
      }
      case 'download': {
        const response = await fetch(`${baseUrl}/descarcare?id=${idDescarcare}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const blob = await response.arrayBuffer();
        return new Response(blob, {
          headers: {
            ...corsHeaders,
            'Content-Type': 'application/zip',
            'Content-Disposition': `attachment; filename="anaf_response_${idDescarcare}.zip"`,
          },
        });
      }
      default:
        return new Response(JSON.stringify({ error: 'Invalid action' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
