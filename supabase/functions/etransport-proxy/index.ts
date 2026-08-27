import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ANAF_ETRANSPORT_PROD = 'https://api.anaf.ro/prod/ETRANSPORT/ws/v1';
// `webserviceapl.anaf.ro` e profilul mTLS al ANAF: serverul cere certificat de
// client în handshake, deci un `Authorization: Bearer` nu ajunge niciodată la
// aplicație — conexiunea pică la TLS, cu o eroare care nu spune de ce.
// Măsurat: openssl arată CertificateRequest pe webserviceapl și NU pe api.anaf.ro;
// un POST cu Bearer dă „000" (fără răspuns) pe primul și 401 pe al doilea.
// Profilul OAuth2 — cel folosit aici — stă pe api.anaf.ro, ca și PROD-ul de
// deasupra, care era deja corect.
const ANAF_ETRANSPORT_TEST = 'https://api.anaf.ro/test/ETRANSPORT/ws/v1';
const ANAF_TOKEN_URL = 'https://logincert.anaf.ro/anaf-oauth2/v1/token';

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

function createJsonResponse(req: Request) {
  return (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
}

// ============================================================================
// SPV Token Management (same pattern as anaf-proxy)
// ============================================================================

/**
 * Secretele SPV stau în `dealership_spv_credentials` — tabelă pe care aplicația
 * o poate SCRIE dar nu o poate CITI. Aici rulăm cu `service_role`, deci le vedem.
 * Datele și modul test au rămas în `dealership_settings` (nu sunt secrete).
 *
 * Copia asta e identică cu cea din `anaf-proxy`. Duplicarea e preexistentă; dacă
 * se atinge una, trebuie atinsă și cealaltă.
 */
async function getSpvToken(
  supabaseAdmin: ReturnType<typeof createClient>,
  dealershipId: string
): Promise<{ token: string; testMode: boolean } | null> {
  const [{ data: settings }, { data: cred }] = await Promise.all([
    supabaseAdmin
      .from('dealership_settings')
      .select('spv_token_expires_at, spv_test_mode, anaf_client_id')
      .eq('dealership_id', dealershipId)
      .maybeSingle(),
    supabaseAdmin
      .from('dealership_spv_credentials')
      .select('spv_token, anaf_client_secret, anaf_refresh_token')
      .eq('dealership_id', dealershipId)
      .maybeSingle(),
  ]);

  if (!cred?.spv_token) return null;

  const testMode = settings?.spv_test_mode ?? true;
  const expiresAt = settings?.spv_token_expires_at ? new Date(settings.spv_token_expires_at) : null;

  if (
    expiresAt &&
    expiresAt < new Date() &&
    cred.anaf_refresh_token &&
    settings?.anaf_client_id &&
    cred.anaf_client_secret
  ) {
    const tokenResponse = await fetch(ANAF_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: cred.anaf_refresh_token,
        client_id: settings.anaf_client_id,
        client_secret: cred.anaf_client_secret,
      }).toString(),
    });

    if (tokenResponse.ok) {
      const tokenData = await tokenResponse.json();
      const now = new Date();
      const newExpiry = new Date(now.getTime() + (tokenData.expires_in ?? 3600) * 1000);

      const secretePayload: Record<string, unknown> = {
        dealership_id: dealershipId,
        spv_token: tokenData.access_token,
        updated_at: now.toISOString(),
      };
      if (tokenData.refresh_token) {
        secretePayload.anaf_refresh_token = tokenData.refresh_token;
      }

      await Promise.all([
        supabaseAdmin
          .from('dealership_spv_credentials')
          .upsert(secretePayload, { onConflict: 'dealership_id' }),
        supabaseAdmin
          .from('dealership_settings')
          .update({
            spv_token_saved_at: now.toISOString(),
            spv_token_expires_at: newExpiry.toISOString(),
          })
          .eq('dealership_id', dealershipId),
      ]);

      return { token: tokenData.access_token, testMode };
    }
    return null;
  }

  return { token: cred.spv_token, testMode };
}

// ============================================================================
// XML Builder — builds e-Transport declaration XML from JSONB data
// ============================================================================

function escapeXml(s: string | null | undefined): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface EtransportDeclarationData {
  tip_operatiune: string;
  scop_operatiune: string;
  data_transport: string;
  tara_partener?: string;
  denumire_partener?: string;
  denumire_transportator: string;
  nr_vehicul: string;
  nr_remorca?: string;
  cod_nc: string;
  denumire_bun: string;
  cantitate?: number;
  unitate_masura?: string;
  greutate_neta?: number;
  greutate_bruta: number;
  valoare: number;
  loc_start_city: string;
  loc_start_county: string;
  loc_start_addr: string;
  loc_end_city: string;
  loc_end_county: string;
  loc_end_addr: string;
  tara_org?: string;
  car_vin?: string;
}

function buildEtransportXml(data: EtransportDeclarationData): string {
  const tara = escapeXml(data.tara_org || 'RO');
  const taraPartener = escapeXml(data.tara_partener || 'RO');
  const greutateNeta = data.greutate_neta || Math.round(data.greutate_bruta * 0.85);

  return `<?xml version="1.0" encoding="UTF-8"?>
<eTransport xmlns="mfp:anaf:dgti:eTransport:declaratie:v2">
  <decl codBirouVamal="" codOperatiune="${escapeXml(data.tip_operatiune)}" scopOperatiune="${escapeXml(data.scop_operatiune)}">
    <notifTraseu>
      <vehiculRutier nr="${escapeXml(data.nr_vehicul)}"${data.nr_remorca ? ` nrRemorca="${escapeXml(data.nr_remorca)}"` : ''} taraOrg="${tara}" />
      <locStartTraseu>
        <adresa>${escapeXml(data.loc_start_addr)}</adresa>
        <localitate>${escapeXml(data.loc_start_city)}</localitate>
        <judet>${escapeXml(data.loc_start_county)}</judet>
        <tara>${tara}</tara>
      </locStartTraseu>
      <locFinalTraseu>
        <adresa>${escapeXml(data.loc_end_addr)}</adresa>
        <localitate>${escapeXml(data.loc_end_city)}</localitate>
        <judet>${escapeXml(data.loc_end_county)}</judet>
        <tara>${taraPartener}</tara>
      </locFinalTraseu>
      <dataTransport>${escapeXml(data.data_transport.split('T')[0])}</dataTransport>
    </notifTraseu>
    <parteneri>
      <furnizor cif="" denumire="${escapeXml(data.denumire_transportator)}" />
      ${data.denumire_partener ? `<beneficiar denumire="${escapeXml(data.denumire_partener)}" tara="${taraPartener}" />` : ''}
    </parteneri>
    <bunuriTransportate>
      <bun codNC="${escapeXml(data.cod_nc)}" denumireMarfa="${escapeXml(data.denumire_bun)}" cantitate="${data.cantitate ?? 1}" unitateMasura="${escapeXml(data.unitate_masura || 'BUC')}" greutateNeta="${greutateNeta}" greutateBruta="${data.greutate_bruta}" valoare="${data.valoare}"${data.car_vin ? ` codIdentificare="${escapeXml(data.car_vin)}"` : ''} />
    </bunuriTransportate>
  </decl>
</eTransport>`;
}

// ============================================================================
// Main handler
// ============================================================================

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  const jsonResponse = createJsonResponse(req);

  try {
    const body = await req.json();
    const { action } = body;

    // Authenticate caller
    const authHeader = req.headers.get('Authorization') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const supabaseAdmin = createClient(Deno.env.get('SUPABASE_URL') ?? '', serviceRoleKey);

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    // Resolve user's dealership
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('dealership_id')
      .eq('id', authData.user.id)
      .single();

    const userDealershipId = profile?.dealership_id || null;
    if (!userDealershipId) {
      return jsonResponse({ error: 'User has no dealership assigned' }, 403);
    }

    const { dealershipId, saleId } = body;
    if (dealershipId && dealershipId !== userDealershipId) {
      return jsonResponse({ error: 'Forbidden: dealership mismatch' }, 403);
    }

    const effectiveDealershipId = dealershipId || userDealershipId;

    // Plan tier gate (Slice 7 — defense-in-depth Layer 3 on top of RLS + RPC guards).
    // e-Transport is part of the Sales workflow; gate on module.sales so basic-plan
    // dealerships can't submit/cancel/sync e-Transport declarations.
    {
      const { data: hasFeature, error: featErr } = await supabaseAdmin.rpc(
        'dealership_has_feature',
        { p_dealership_id: effectiveDealershipId, p_feature_code: 'module.sales' }
      );
      if (featErr || !hasFeature) {
        return jsonResponse({ error: 'feature_not_in_plan', feature: 'module.sales' }, 403);
      }
    }

    // Get SPV token
    const creds = await getSpvToken(supabaseAdmin, effectiveDealershipId);
    if (!creds) {
      return jsonResponse(
        { error: 'Token SPV nu este configurat. Conectați-vă la ANAF din Setări.' },
        400
      );
    }

    const base = creds.testMode ? ANAF_ETRANSPORT_TEST : ANAF_ETRANSPORT_PROD;
    let result: unknown;

    switch (action) {
      // ================================================================
      // Upload: build XML from sale data and submit to ANAF
      // ================================================================
      case 'upload': {
        if (!saleId) return jsonResponse({ error: 'saleId required' }, 400);

        // Fetch sale with etransport_data
        const { data: sale, error: saleErr } = await supabaseAdmin
          .from('sales')
          .select(
            'id, sale_price, etransport_data, etransport_status, car_id, cars(make, model, vin)'
          )
          .eq('id', saleId)
          .eq('dealership_id', effectiveDealershipId)
          .single();

        if (saleErr || !sale) {
          return jsonResponse({ error: 'Vânzare negăsită' }, 404);
        }

        if (!sale.etransport_data) {
          return jsonResponse({ error: 'Datele e-Transport nu sunt completate' }, 400);
        }

        // Get dealership info for supplier CUI
        const { data: dealership } = await supabaseAdmin
          .from('dealerships')
          .select('cui, company_name')
          .eq('id', effectiveDealershipId)
          .single();

        if (!dealership?.cui) {
          return jsonResponse({ error: 'CUI-ul firmei nu este configurat în Setări' }, 400);
        }

        const etData = sale.etransport_data as EtransportDeclarationData;
        const carData = Array.isArray(sale.cars) ? sale.cars[0] : sale.cars;

        // Build XML from JSONB data
        const xml = buildEtransportXml({
          ...etData,
          denumire_transportator: dealership.company_name || '',
          denumire_bun: `${carData?.make || ''} ${carData?.model || ''}`.trim() || 'Autoturism',
          valoare: sale.sale_price || 0,
          car_vin: carData?.vin || etData.car_vin,
        });

        // Submit to ANAF
        const response = await fetch(`${base}/upload/ETRANSPORT/${dealership.cui}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/xml',
            Authorization: `Bearer ${creds.token}`,
          },
          body: xml,
        });

        const anafResponse = await response.json();

        // Update sale record
        const updateData: Record<string, unknown> = {
          etransport_sent_at: new Date().toISOString(),
        };

        if (anafResponse?.index_incarcare) {
          updateData.etransport_upload_id = String(anafResponse.index_incarcare);
          updateData.etransport_status = 'sent';
          updateData.etransport_error = null;
        }
        if (anafResponse?.UIT) {
          updateData.etransport_uit = anafResponse.UIT;
          updateData.etransport_status = 'confirmed';
        }
        if (anafResponse?.Errors?.length) {
          updateData.etransport_status = 'error';
          updateData.etransport_error =
            anafResponse.Errors.map((e: { errorMessage?: string }) => e.errorMessage).join('; ') ||
            'Eroare ANAF necunoscută';
        }

        await supabaseAdmin
          .from('sales')
          .update(updateData)
          .eq('id', saleId)
          .eq('dealership_id', effectiveDealershipId);

        result = {
          success: !anafResponse?.Errors?.length,
          upload_id: anafResponse?.index_incarcare || null,
          uit: anafResponse?.UIT || null,
          error: anafResponse?.Errors?.[0]?.errorMessage || null,
          anaf_response: anafResponse,
        };
        break;
      }

      // ================================================================
      // Status: check declaration status by upload ID
      // ================================================================
      case 'status': {
        if (!saleId) return jsonResponse({ error: 'saleId required' }, 400);

        // Fetch sale to get upload_id
        const { data: sale, error: saleErr } = await supabaseAdmin
          .from('sales')
          .select('id, etransport_upload_id')
          .eq('id', saleId)
          .eq('dealership_id', effectiveDealershipId)
          .single();

        if (saleErr || !sale) {
          return jsonResponse({ error: 'Vânzare negăsită' }, 404);
        }

        if (!sale.etransport_upload_id) {
          return jsonResponse({ error: 'Declarația nu a fost încă trimisă la ANAF' }, 400);
        }

        const response = await fetch(
          `${base}/stareMesaj?id_incarcare=${sale.etransport_upload_id}`,
          { headers: { Authorization: `Bearer ${creds.token}` } }
        );

        const anafResponse = await response.json();

        // Update sale based on response
        const updateData: Record<string, unknown> = {};

        if (anafResponse?.UIT) {
          updateData.etransport_uit = anafResponse.UIT;
          updateData.etransport_status = 'confirmed';
          updateData.etransport_error = null;
        } else if (anafResponse?.stare === 'nok' || anafResponse?.Errors) {
          updateData.etransport_status = 'error';
          updateData.etransport_error =
            anafResponse?.Errors?.[0]?.errorMessage || 'Declarație respinsă de ANAF';
        }

        if (Object.keys(updateData).length > 0) {
          await supabaseAdmin
            .from('sales')
            .update(updateData)
            .eq('id', saleId)
            .eq('dealership_id', effectiveDealershipId);
        }

        result = {
          status: anafResponse?.stare || 'pending',
          uit: anafResponse?.UIT || null,
          error: anafResponse?.Errors?.[0]?.errorMessage || null,
          anaf_response: anafResponse,
        };
        break;
      }

      // ================================================================
      // List: list recent declarations
      // ================================================================
      case 'list': {
        const { data: dealership } = await supabaseAdmin
          .from('dealerships')
          .select('cui')
          .eq('id', effectiveDealershipId)
          .single();

        if (!dealership?.cui) {
          return jsonResponse({ error: 'CUI-ul firmei nu este configurat' }, 400);
        }

        const days = body.zile ?? 30;
        const response = await fetch(`${base}/lista/${days}/${dealership.cui}`, {
          headers: { Authorization: `Bearer ${creds.token}` },
        });

        result = await response.json();
        break;
      }

      default:
        return jsonResponse({ error: 'Invalid action. Use: upload, status, list' }, 400);
    }

    return jsonResponse(result);
  } catch (error) {
    console.error('etransport-proxy error:', error);
    return createJsonResponse(req)({ error: error.message }, 500);
  }
});
