/**
 * Ușa spre ANAF: de aici pleacă dealerul să-și lege contul lui de SPV.
 *
 * ## 🟥 DOUĂ feluri de credențiale ANAF. Nu se confundă.
 *
 * Numele lor seamănă destul cât să te păcălească, dar sunt lucruri diferite,
 * ale unor oameni diferiți, ținute în locuri diferite:
 *
 * | | **1. Ale NOASTRE (PRIMKRON)** | **2. Ale DEALERULUI** |
 * |---|---|---|
 * | ce e | `ANAF_CLIENT_ID` + `ANAF_CLIENT_SECRET` | tokenul lui de SPV |
 * | cine le dă | ANAF, o singură dată, aplicației PRIMKRON | ANAF, fiecărui dealer, după ce se semnează cu certificatul LUI |
 * | câte sunt | **UNA** pereche, pentru tot produsul | **UNA pe fiecare dealer** |
 * | unde stau | **secrete de edge function** (`ANAF_CLIENT_ID`, `ANAF_CLIENT_SECRET`) | masa `dealership_spv_credentials` |
 * | cine le vede | doar serverul | doar serverul |
 * | ce se strică fără ele | **nimeni** nu se poate conecta | doar ACEL dealer nu poate trimite facturi |
 *
 * Comparație: noi suntem firma de taxi cu licență de la primărie (una
 * singură). Fiecare șofer are permisul lui. Licența firmei nu conduce nicio
 * mașină, și niciun permis nu ține loc de licență.
 *
 * ⚠️ **Certificatul digital e al DEALERULUI, nu al nostru.** Noi nu-l vedem
 * niciodată și nu-l putem păstra: el se folosește în browserul lui, pe pagina
 * ANAF, ca să semneze cererea. Noi primim înapoi doar tokenul.
 *
 * 🟥 Greșeala de evitat, făcută pe 15 aug 2026: „`dealership_spv_credentials`
 * e goală" NU înseamnă „n-avem credențiale de aplicație". Înseamnă doar că
 * niciun dealer n-a apăsat încă butonul. Ca să afli dacă ALE NOASTRE sunt
 * puse, întrebi lista de secrete a proiectului, nu masa dealerilor:
 *
 *     curl -s "https://api.supabase.com/v1/projects/<ref>/secrets" \
 *       -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN"
 *
 * ANAF interzice modelul „fiecare dealer își aduce propriul Client ID" — de
 * aceea interfața nu-l mai cere, și de aceea perechea noastră e singura.
 */

import { encode as hexEncode } from 'https://deno.land/std@0.168.0/encoding/hex.ts';
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ANAF_AUTHORIZE_URL = 'https://logincert.anaf.ro/anaf-oauth2/v1/authorize';

const ALLOWED_ORIGINS = [
  'https://app.primkron.ro',
  'https://admin.primkron.ro',
  'https://primkron.ro',
  'https://www.primkron.ro',
  'http://localhost:8080',
  'http://admin.localhost:8080',
  'http://localhost:5173',
];

function getCorsHeaders(req: Request) {
  const origin = req.headers.get('Origin') || '';
  const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, baggage, sentry-trace',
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

    /* Poarta de plan stă AICI, la intrare, nu doar la ieșire.
     *
     * `anaf-proxy` verifica `module.invoices` (Platinum) la fiecare acțiune, dar
     * conectarea nu verifica nimic. Deci un dealer Silver își scotea stick-ul
     * din seif, îl băga în calculator, căuta Chrome, introducea PIN-ul, vedea
     * „Firma ta e conectată" — și afla abia la PRIMA FACTURĂ că n-are voie.
     *
     * Lacătul era la barieră, după ce omul încărcase marfa în mașină. Acum e la
     * ușă. Aceeași funcție de plan ca peste tot (`dealership_has_feature`), deci
     * nu se poate ocoli lovind direct funcția din afara aplicației.
     */
    const { data: arePlanul, error: eroarePlan } = await admin.rpc('dealership_has_feature', {
      p_dealership_id: profile.dealership_id,
      p_feature_code: 'module.invoices',
    });

    if (eroarePlan || !arePlanul) {
      return new Response(
        JSON.stringify({
          error: 'feature_not_in_plan',
          feature: 'module.invoices',
          message:
            'Trimiterea facturilor la ANAF este inclusă în planul Platinum. Schimbă planul din Setări → Plan & Facturare.',
        }),
        {
          status: 403,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        }
      );
    }

    /* Client ID-ul e al PLATFORMEI. Punct — fără portiță per-dealer.
     *
     * Procedura oficială ANAF o cere explicit, ca regulă de securitate:
     * „este fundamental ca dezvoltatorul software să fie identificat unic
     * printr-un client id și nu utilizatorii […] Utilizatorii înregistrați în
     * SPV nu trebuie să își creeze cont prin intermediul acestei aplicații".
     *
     * Ce deosebește dealerii între ei nu e client id-ul, ci CERTIFICATUL cu
     * care se autentifică: ANAF emite tokenul pe serialul lui. Client id-ul
     * spune „cine a scris programul", certificatul spune „cine e firma".
     *
     * 🟥 Portița per-dealership a fost SCOASĂ pe 6 aug 2026, după ce s-a văzut
     * ce face. În `dealership_settings.anaf_client_id` rămăsese `fgtyhft` —
     * șapte litere scrise la întâmplare în vechea rubrică din interfață, de
     * când exista. Apeși „Conectează", ești dus pe ANAF, și acolo primești o
     * pagină albă cu:
     *
     *   {"error":"invalid_client","error_description":"Invalid client_id fgtyhft"}
     *
     * Fără buton de întoarcere, fără nimic. Iar portița nici măcar n-avea cum
     * să funcționeze vreodată: ANAF INTERZICE un client id per contribuabil.
     * Deci singurul lucru pe care îl putea face era ăsta.
     *
     * Mai bine îi spunem din prima că nu e configurat, decât să-l trimitem
     * într-un drum care se termină sigur într-un zid.
     *
     * Geamăn în `anaf-oauth-callback` și `anaf-proxy` — se schimbă toate trei
     * odată.
     */
    const clientId = Deno.env.get('ANAF_CLIENT_ID');

    if (!clientId) {
      return new Response(
        JSON.stringify({
          error:
            'Integrarea ANAF nu e configurată încă pe platformă. Contactează administratorul Primkron.',
        }),
        {
          status: 400,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        }
      );
    }

    const redirectUri = `${supabaseUrl}/functions/v1/anaf-oauth-callback`;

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
