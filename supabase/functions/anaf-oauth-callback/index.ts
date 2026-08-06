import { encode as hexEncode } from 'https://deno.land/std@0.168.0/encoding/hex.ts';
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ANAF_TOKEN_URL = 'https://logincert.anaf.ro/anaf-oauth2/v1/token';

/**
 * Unde trimitem omul înapoi, după ce ANAF ne-a răspuns.
 *
 * ## Ce s-ar fi văzut
 *
 * Dealerul îşi bagă stick-ul, se autentifică la ANAF, ANAF confirmă — şi
 * browserul lui aterizează pe `http://localhost:8080`, o adresă care există
 * doar pe calculatorul unui programator. Pagina nu se încarcă. Omul crede că
 * n-a mers şi încearcă din nou, deşi tokenul fusese deja salvat.
 *
 * Măsurat pe 6 aug 2026: `SITE_URL` nu e setat pe proiect, iar răspunsul real
 * al funcţiei conţinea `location: http://localhost:8080/setari/integrari`.
 *
 * ## Regula
 *
 * `SITE_URL` rămâne prima alegere — e singura care ştie de adrese de probă sau
 * de previzualizare. Când lipseşte, ne uităm la Supabase: dacă Supabase însuşi
 * rulează local, suntem pe calculatorul cuiva şi `localhost` e corect. Dacă
 * Supabase e în cloud, `localhost` e sigur greşit.
 */
function adresaAplicatiei(): string {
  const setat = Deno.env.get('SITE_URL');
  if (setat) return setat;

  const supabase = Deno.env.get('SUPABASE_URL') ?? '';
  const local = supabase.includes('localhost') || supabase.includes('127.0.0.1');
  return local ? 'http://localhost:8080' : 'https://app.primkron.ro';
}

/**
 * Verify HMAC-signed OAuth state to prevent CSRF.
 * State format: "dealership_id:user_id:timestamp:signature"
 * Signature = HMAC-SHA256(dealership_id:user_id:timestamp, secret)
 */
async function verifyOAuthState(
  state: string,
  secret: string
): Promise<{ dealershipId: string; userId: string } | null> {
  const parts = state.split(':');
  if (parts.length < 4) return null;

  const signature = parts.pop()!;
  const timestamp = parts.pop()!;
  const userId = parts.pop()!;
  const dealershipId = parts.join(':'); // dealership_id could theoretically contain colons (UUIDs don't, but be safe)

  if (!dealershipId || !userId || !timestamp || !signature) return null;

  // Reject states older than 10 minutes
  const stateAge = Date.now() - Number(timestamp);
  if (Number.isNaN(stateAge) || stateAge > 10 * 60 * 1000 || stateAge < 0) return null;

  // Verify HMAC signature
  const payload = `${dealershipId}:${userId}:${timestamp}`;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  const expectedSig = new TextDecoder().decode(hexEncode(new Uint8Array(sig)));

  if (signature !== expectedSig) return null;

  return { dealershipId, userId };
}

/**
 * ANAF OAuth2 Callback Edge Function
 *
 * Flow:
 *  1. User clicks "Conectare ANAF" in the CRM settings
 *  2. Browser redirects to ANAF authorize URL
 *  3. After authentication, ANAF redirects here with ?code=XXX
 *  4. This function exchanges the code for access_token + refresh_token
 *  5. Tokens are stored in dealership_settings
 *  6. User is redirected back to /setari/integrari
 *     🟥 Ruta e ROMÂNEASCĂ. `/settings` nu există — `DealerRoutes.tsx` o prinde
 *     cu <NotFound />, deci tokenurile se salvau dar omul vedea „pagina nu
 *     există" şi credea că a eşuat.
 *
 * 🟥 `verify_jwt` TREBUIE să rămână `false` (vezi `supabase/config.toml`).
 * ANAF redirectează BROWSERUL aici — o navigare simplă, fără antet
 * `Authorization`. Cu poarta pornită, Supabase răspunde 401 înainte ca vreo
 * linie de mai jos să ruleze, iar conexiunea nu se poate încheia NICIODATĂ.
 * Măsurat pe 6 aug 2026, pe funcţia publicată: fără antet → 401
 * `UNAUTHORIZED_NO_AUTH_HEADER`; cu antet → 302.
 *
 * Poarta adevărată e semnătura HMAC din `state`, verificată mai jos. Probat în
 * aceeaşi zi: cu poarta închisă, un `state` inventat primeşte „Sesiune OAuth
 * invalidă" şi funcţia nu atinge baza.
 */
serve(async (req: Request) => {
  // Only GET is expected (ANAF redirects via GET)
  if (req.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers':
          'authorization, x-client-info, apikey, content-type, baggage, sentry-trace',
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

    // Verify HMAC-signed state (CSRF protection)
    const hmacSecret =
      Deno.env.get('OAUTH_STATE_SECRET') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!hmacSecret) {
      console.error(
        'OAUTH_STATE_SECRET and SUPABASE_SERVICE_ROLE_KEY both missing — cannot verify state'
      );
      return redirectWithError('Eroare de configurare server. Contactează administratorul.');
    }
    const verified = await verifyOAuthState(state, hmacSecret);

    if (!verified) {
      console.error('OAuth state verification failed — possible CSRF attempt');
      return redirectWithError('Sesiune OAuth invalidă sau expirată. Încearcă din nou.');
    }

    const { dealershipId, userId } = verified;

    // Use service role to write tokens (user auth is not available in redirect)
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    // Verify the user belongs to this dealership (defense in depth)
    const { data: userProfile } = await supabaseAdmin
      .from('profiles')
      .select('dealership_id')
      .eq('id', userId)
      .single();

    if (!userProfile || userProfile.dealership_id !== dealershipId) {
      console.error(`User ${userId} does not belong to dealership ${dealershipId}`);
      return redirectWithError('Nu ai acces la acest dealership.');
    }

    // `anaf_client_id` nu e secret şi a rămas în setări; `anaf_client_secret` e în
    // `dealership_spv_credentials`, unde numai `service_role` poate citi.
    const [{ data: settings, error: settingsError }, { data: cred }] = await Promise.all([
      supabaseAdmin
        .from('dealership_settings')
        .select('anaf_client_id')
        .eq('dealership_id', dealershipId)
        .single(),
      supabaseAdmin
        .from('dealership_spv_credentials')
        .select('anaf_client_secret')
        .eq('dealership_id', dealershipId)
        .maybeSingle(),
    ]);

    /* Credenţialele PLATFORMEI au întâietate — vezi comentariul lung din
     * `anaf-oauth-init`. Rândul per-dealership rămâne portiţă. Geamăn în
     * `anaf-oauth-init` şi `anaf-proxy`: se schimbă toate trei odată. */
    const clientId = Deno.env.get('ANAF_CLIENT_ID') || settings?.anaf_client_id;
    const clientSecret = Deno.env.get('ANAF_CLIENT_SECRET') || cred?.anaf_client_secret;

    if (settingsError && !Deno.env.get('ANAF_CLIENT_ID')) {
      return redirectWithError('Nu am putut citi setările dealershipului.');
    }
    if (!clientId || !clientSecret) {
      return redirectWithError(
        'Integrarea ANAF nu e configurată pe platformă. Contactează administratorul Primkron.'
      );
    }

    const siteUrl = adresaAplicatiei();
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
        client_id: clientId,
        client_secret: clientSecret,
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

    // Secretele într-o tabelă, restul în cealaltă.
    const [{ error: secreteError }, { error: updateError }] = await Promise.all([
      supabaseAdmin.from('dealership_spv_credentials').upsert(
        {
          dealership_id: dealershipId,
          spv_token: access_token,
          anaf_refresh_token: refresh_token ?? null,
          updated_at: now.toISOString(),
        },
        { onConflict: 'dealership_id' }
      ),
      supabaseAdmin
        .from('dealership_settings')
        .update({
          spv_token_saved_at: now.toISOString(),
          spv_token_expires_at: expiresAt.toISOString(),
          anaf_token_type: 'oauth2',
          /* Ziua din care se numără anul. Se scrie DOAR aici, la conectarea cu
             certificatul — `anaf-proxy` nu o atinge la reînnoirile automate,
             altfel s-ar împinge la infinit şi n-ar mai anunţa niciodată. */
          anaf_conectat_la: now.toISOString(),
        })
        .eq('dealership_id', dealershipId),
    ]);

    if (secreteError || updateError) {
      console.error('Failed to save tokens:', secreteError ?? updateError);
      return redirectWithError('Eroare la salvarea token-urilor în baza de date');
    }

    // Redirect user back to settings with success
    return new Response(null, {
      status: 302,
      headers: {
        Location: `${siteUrl}/setari/integrari#oauth=success`,
      },
    });
  } catch (error) {
    console.error('OAuth callback error:', error);
    return redirectWithError('Eroare internă la procesarea callback-ului');
  }
});

function redirectWithError(message: string): Response {
  const siteUrl = adresaAplicatiei();
  const encodedMessage = encodeURIComponent(message);
  return new Response(null, {
    status: 302,
    headers: {
      Location: `${siteUrl}/setari/integrari#oauth=error&message=${encodedMessage}`,
    },
  });
}
