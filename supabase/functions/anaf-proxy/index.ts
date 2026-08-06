import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { strFromU8, unzipSync } from 'https://esm.sh/fflate@0.8.2';

const ANAF_EFACTURA_PROD = 'https://api.anaf.ro/prod/FCTEL/rest';
const ANAF_EFACTURA_TEST = 'https://api.anaf.ro/test/FCTEL/rest';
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

/**
 * Răspunsul ANAF la `upload` şi `stareMesaj` e XML, NU JSON.
 *
 * ## Ce s-ar fi văzut
 *
 * Prima factură trimisă vreodată ar fi picat cu o eroare de sintaxă, iar
 * dealerul ar fi rămas cu un număr fiscal consumat şi un mesaj tehnic fără
 * înţeles. Codul făcea `await response.json()` pe amândouă.
 *
 * ## Forma răspunsului
 *
 * Un singur element, cu totul în atribute:
 *
 *   <header dateResponse="202608061430" ExecutionStatus="0" index_incarcare="5024331779"/>
 *   <header stare="ok" id_descarcare="..."/>
 *
 * iar la respingere apar copii `<Errors errorMessage="[BR-RO-010]-..."/>`.
 *
 * ## De ce expresii regulate şi nu un parser de XML
 *
 * Deno nu are `DOMParser`, iar aducerea unei biblioteci pentru un element fără
 * copii imbricaţi ar fi disproporţionată. Forma e fixată de schema ANAF: un
 * antet cu atribute plus o listă plată de erori. Dacă ANAF schimbă structura,
 * `index_incarcare` iese `null` şi apelantul semnalează — nu ghiceşte.
 */
function citesteRaspunsulAnaf(xmlText: string): Record<string, unknown> {
  const atribut = (nume: string): string | null => {
    const m = xmlText.match(new RegExp(`${nume}\\s*=\\s*"([^"]*)"`));
    return m ? m[1] : null;
  };

  const erori = [...xmlText.matchAll(/errorMessage\s*=\s*"([^"]*)"/g)].map((m) =>
    m[1]
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
  );

  const index = atribut('index_incarcare');
  const stare = atribut('stare');

  return {
    index_incarcare: index,
    id_descarcare: atribut('id_descarcare'),
    stare,
    ExecutionStatus: atribut('ExecutionStatus'),
    dateResponse: atribut('dateResponse'),
    // O respingere e o respingere indiferent ce spune `ExecutionStatus`: ANAF a
    // folosit acelaşi „0" şi pe răspunsuri care conţineau erori.
    errors: erori,
    /* `ok` cere DOVADĂ, nu doar lipsa erorilor.
     *
     * Probat pe formele reale (6 aug 2026): cu regula „fără erori = ok", un
     * `<html>502 Bad Gateway</html>` de la un proxy căzut ieşea `ok: true` şi
     * factura s-ar fi marcat ca trimisă fără să fi plecat nicăieri. Tăcerea nu
     * e confirmare. */
    ok: erori.length === 0 && (index !== null || stare !== null),
    raw: xmlText.slice(0, 2000),
  };
}

/**
 * Ce scoatem dintr-o factură primită de la un furnizor prin SPV.
 *
 * ## Ce se vedea
 *
 * Fila „Primite" arăta rânduri cu coloanele goale: fără furnizor, fără număr,
 * fără sume. Nu era un defect de afişare — datele chiar nu existau. Lista de la
 * ANAF (`listaMesajeFactura`) dă doar ANTETUL mesajului: cine, când, ce fel.
 * Factura însăşi stă într-o arhivă, care trebuie cerută şi desfăcută separat.
 *
 * ## Trei capcane, toate probate
 *
 * 1. **Arhiva are DOUĂ fişiere**: factura şi semnătura. Luat primul la
 *    întâmplare, ajungi să citeşti semnătura.
 * 2. **Furnizorul şi clientul arată la fel** în XML — aceleaşi etichete, alt
 *    părinte. Se caută întâi SECŢIUNEA furnizorului, apoi eticheta în ea;
 *    altfel scrii numele propriului dealer ca furnizor.
 * 3. **Factura în valută are DOUĂ blocuri de taxă**: al doilea e acelaşi TVA
 *    spus în lei. Se ia PRIMUL — altfel o factură de 1.000 € raportează 1.071
 *    ca fiind euro.
 *
 * Prefixele de namespace (`cbc:`, `cac:`) NU sunt garantate — fiecare furnizor
 * îşi alege ale lui, sau niciunul. De asta se potriveşte pe numele local.
 *
 * 🟥 Ce nu se poate citi rămâne `null`. Nu se pune zero şi nu se ghiceşte: un
 * câmp gol se arată ca „date lipsă", iar o sumă inventată arată exact ca una
 * adevărată.
 */
function alegeFacturaDinArhiva(fisiere: Record<string, Uint8Array>): string | null {
  const candidati = Object.keys(fisiere).filter(
    (n) => n.toLowerCase().endsWith('.xml') && !/semnatura|signature/i.test(n)
  );
  /* Rădăcina se verifică ÎNTOTDEAUNA, chiar când e un singur candidat: la
     mesajele de tip „ERORI FACTURA" arhiva conţine un `<header>` cu erori, nu
     o factură. Fără verificare, ar intra în bază nouă câmpuri goale şi nimeni
     n-ar şti de ce. */
  for (const n of candidati) {
    if (/<(?:\w+:)?(Invoice|CreditNote)[\s>]/.test(strFromU8(fisiere[n]))) return n;
  }
  return null;
}

/**
 * Momentul trimis de ANAF: `202607261030` — an, lună, zi, oră, minut, lipite.
 *
 * Postgres refuză şirul aşa cum vine (`22008: timestamp out of range`), deci
 * ORICE mesaj pica la scriere. Probat.
 *
 * Se întoarce cu numele zonei, nu cu un decalaj scris de mână: ANAF dă ora
 * României, iar România mută ceasul de două ori pe an. Cu „+02:00" fix,
 * facturile de dimineaţă ar sări cu o zi jumătate de an. Postgres ştie singur
 * când e ora de vară dacă îi dai `Europe/Bucharest`.
 *
 * Ce nu se potriveşte cu tiparul iese `null` — nu se ghiceşte o dată.
 */
function momentulAnaf(brut: unknown): string | null {
  const t = typeof brut === 'string' ? brut.trim() : '';
  const m = t.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/);
  if (!m) return null;
  const [, an, luna, zi, ora, minut] = m;
  return `${an}-${luna}-${zi} ${ora}:${minut}:00 Europe/Bucharest`;
}

/** Conţinutul unei etichete, indiferent de prefixul de namespace. */
function eticheta(xml: string, nume: string): string | null {
  const m = xml.match(new RegExp(`<(?:\\w+:)?${nume}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${nume}>`));
  return m ? m[1].trim() : null;
}

/** O secţiune întreagă, ca să nu confundăm furnizorul cu clientul. */
function sectiune(xml: string, nume: string): string {
  return eticheta(xml, nume) ?? '';
}

function numarSauNull(text: string | null): number | null {
  if (text == null) return null;
  const n = Number(text.replace(/\s/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** Toate apariţiile unei secţiuni, în ordinea din document. */
function toateSectiunile(xml: string, nume: string): string[] {
  const re = new RegExp(`<(?:\\w+:)?${nume}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${nume}>`, 'g');
  return [...xml.matchAll(re)].map((m) => m[1]);
}

function citesteFacturaPrimita(xml: string) {
  const furnizor = sectiune(xml, 'AccountingSupplierParty');
  const totaluri = sectiune(xml, 'LegalMonetaryTotal');
  const moneda = eticheta(xml, 'DocumentCurrencyCode');

  /* 🟥 TVA-ul se alege după MONEDĂ, nu după poziţie.
   *
   * O factură în valută are DOUĂ blocuri de taxă: al doilea e acelaşi TVA spus
   * în lei (BT-111). Cine ia „primul găsit" merge din noroc — ordinea nu e
   * garantată de nimic. Cine ia ultimul scrie lei într-un câmp de euro.
   *
   * Se ia blocul al cărui `currencyID` e chiar moneda documentului. Dacă niciunul
   * nu se potriveşte (factură în lei, unde `currencyID` poate lipsi), rămâne
   * primul — acolo nu există ambiguitate, e un singur bloc. */
  const taxe = toateSectiunile(xml, 'TaxTotal');
  const primaTaxa =
    (moneda && taxe.find((t) => new RegExp(`currencyID="${moneda}"`).test(t))) ?? taxe[0] ?? '';

  return {
    // Denumirea legală (BT-27) are întâietate; numele comercial (BT-28) e rezerva.
    supplier_name:
      eticheta(sectiune(furnizor, 'PartyLegalEntity'), 'RegistrationName') ??
      eticheta(sectiune(furnizor, 'PartyName'), 'Name'),
    invoice_number: eticheta(xml, 'ID'),
    invoice_date: eticheta(xml, 'IssueDate'),
    currency: eticheta(xml, 'DocumentCurrencyCode'),
    total_without_vat: numarSauNull(eticheta(totaluri, 'TaxExclusiveAmount')),
    vat_total: numarSauNull(eticheta(primaTaxa, 'TaxAmount')),
    total_with_vat: numarSauNull(eticheta(totaluri, 'TaxInclusiveAmount')),
  };
}

// jsonResponse is created per-request to capture the correct req for CORS
function createJsonResponse(req: Request) {
  return (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
}

/**
 * Credenţialele SPV ale unui dealership. Auto-refresh dacă tokenul a expirat.
 *
 * Secretele (`spv_token`, `anaf_client_secret`, `anaf_refresh_token`) trăiesc în
 * `dealership_spv_credentials`, o tabelă pe care aplicaţia o poate SCRIE dar nu
 * o poate CITI. Funcţia asta rulează cu `service_role`, deci le vede. Restul —
 * datele, modul test, `anaf_client_id` — au rămas în `dealership_settings`,
 * fiindcă nu sunt secrete şi interfaţa are nevoie de ele.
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

  /* Credenţialele PLATFORMEI au întâietate — vezi comentariul lung din
   * `anaf-oauth-init`. Geamăn în `anaf-oauth-init` şi `anaf-oauth-callback`:
   * se schimbă toate trei odată. */
  const clientId = Deno.env.get('ANAF_CLIENT_ID') || settings?.anaf_client_id;
  const clientSecret = Deno.env.get('ANAF_CLIENT_SECRET') || cred.anaf_client_secret;

  // Check if token expired or about to expire (5 min buffer) and try auto-refresh
  const expiresAt = settings?.spv_token_expires_at ? new Date(settings.spv_token_expires_at) : null;
  const bufferMs = 5 * 60 * 1000; // 5 minutes before expiry
  const trebuieReinnoit = Boolean(expiresAt && expiresAt.getTime() - bufferMs < Date.now());

  /* Un token expirat fără cu ce să fie reînnoit e o pană TĂCUTĂ: până acum
   * condiţia de mai jos pica pe negândite, iar dealerul primea de la ANAF un
   * 401 fără explicaţie. Cazul are exact două cauze şi merită spuse pe nume. */
  if (trebuieReinnoit && !cred.anaf_refresh_token) {
    console.error('Token expirat şi fără refresh token', { dealershipId });
  }
  if (trebuieReinnoit && (!clientId || !clientSecret)) {
    console.error('Token expirat şi fără credenţiale de platformă', { dealershipId });
  }

  if (trebuieReinnoit && cred.anaf_refresh_token && clientId && clientSecret) {
    const tokenResponse = await fetch(ANAF_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: cred.anaf_refresh_token,
        client_id: clientId,
        client_secret: clientSecret,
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
    // Refresh failed — don't return stale expired token
    return null;
  }

  return { token: cred.spv_token, testMode };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  const jsonResponse = createJsonResponse(req);

  try {
    const body = await req.json();
    const { action, source } = body;

    // Authenticate caller
    const authHeader = req.headers.get('Authorization') ?? '';
    const bearerToken = authHeader.replace('Bearer ', '');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

    const supabaseAdmin = createClient(Deno.env.get('SUPABASE_URL') ?? '', serviceRoleKey);

    // pg_cron sends the service_role key — verify it matches exactly
    const isCronCall = source === 'pg_cron' && bearerToken === serviceRoleKey;

    let userDealershipId: string | null = null;

    if (!isCronCall) {
      const supabase = createClient(
        Deno.env.get('SUPABASE_URL') ?? '',
        Deno.env.get('SUPABASE_ANON_KEY') ?? '',
        { global: { headers: { Authorization: authHeader } } }
      );
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }

      // Resolve user's dealership for ownership validation
      const { data: profile } = await supabaseAdmin
        .from('profiles')
        .select('dealership_id')
        .eq('id', authData.user.id)
        .single();
      userDealershipId = profile?.dealership_id || null;
    }

    // `token` şi `testMode` NU se mai citesc din corpul cererii — vezi
    // `credentialeSpv` mai jos. Dacă un client vechi le mai trimite, sunt ignorate.
    /* `cui` NU se mai citeşte din corpul cererii — vezi `cuiDealer` mai jos.
       Dacă un client vechi îl mai trimite, e ignorat. */
    const { xml, indexIncarcare, idDescarcare, dealershipId, zile, filtru } = body;

    // Ownership check: non-cron callers MUST have a valid dealership
    if (!isCronCall) {
      if (!userDealershipId) {
        return jsonResponse({ error: 'User has no dealership assigned' }, 403);
      }
      if (dealershipId && dealershipId !== userDealershipId) {
        return jsonResponse({ error: 'Forbidden: dealership mismatch' }, 403);
      }

      // Plan tier gate (Slice 7 — defense-in-depth Layer 3 on top of RLS + RPC guards).
      // ANAF e-Factura is part of the Invoices module (Platinum-only).
      // Cron path is exempt: pg_cron syncs ANAF inboxes across all dealerships
      // and the per-dealership work below is harmless for tenants without the
      // feature (writes are RLS-blocked at the table level anyway).
      const effectiveDealershipId = dealershipId || userDealershipId;
      const { data: hasFeature, error: featErr } = await supabaseAdmin.rpc(
        'dealership_has_feature',
        { p_dealership_id: effectiveDealershipId, p_feature_code: 'module.invoices' }
      );
      if (featErr || !hasFeature) {
        return jsonResponse({ error: 'feature_not_in_plan', feature: 'module.invoices' }, 403);
      }
    }

    /**
     * CUI-ul pe care îl vede ANAF se ia din BAZĂ, nu din cererea browserului.
     *
     * Înainte, `upload` punea în adresă `cif=${cui}` cu valoarea venită din
     * corpul cererii. Proprietatea se verifica pe `dealershipId`, dar `cui`
     * nu se verifica NICIODATĂ — deci un utilizator putea trimite facturi sub
     * CUI-ul altei firme, folosind cheia firmei lui la ANAF.
     *
     * Comparaţie: verificam că omul are voie să intre pe uşă, dar îl lăsam să
     * scrie singur ce nume trece în registru.
     *
     * Aceeaşi scăpare era la `list_messages` (citea facturile primite ale
     * oricui) şi la `etransport_*`. `sync_inbox` şi `test_connection` o făceau
     * deja corect; acum o fac toate la fel, într-un singur loc.
     */
    let cuiDealer: string | null = null;
    if (!isCronCall && userDealershipId) {
      const { data: dealerCui } = await supabaseAdmin
        .from('dealerships')
        .select('cui')
        .eq('id', userDealershipId)
        .single();
      cuiDealer = dealerCui?.cui ?? null;
    }
    /**
     * Credenţialele SPV se rezolvă pe SERVER, din dealership-ul apelantului.
     *
     * Înainte, `token` venea din corpul cererii: clientul citea coloana
     * `dealership_settings.spv_token` şi o trimitea înapoi. Politica de SELECT
     * pe tabela aia e „Users see own dealership settings" — TOŢI membrii
     * dealerului, nu doar proprietarul — deci orice agent putea lua cheia
     * firmei la ANAF şi o putea folosi în afara aplicaţiei. Acum cheia nu mai
     * trece niciodată prin browser.
     *
     * `testMode` avea aceeaşi problemă, cu efect diferit: clientul alegea
     * TEST vs PROD pe un flux fiscal. Vine tot din setări.
     *
     * Rezolvarea e leneşă şi memorată: `getSpvToken` poate face un refresh
     * OAuth2, iar acela nu trebuie repetat de două ori într-o cerere.
     */
    const dealershipSpv = isCronCall ? (dealershipId ?? null) : userDealershipId;
    let credCache: { token: string; testMode: boolean } | null | undefined;
    const credentialeSpv = async () => {
      if (credCache === undefined) {
        credCache = dealershipSpv ? await getSpvToken(supabaseAdmin, dealershipSpv) : null;
      }
      return credCache;
    };

    let result: unknown;

    switch (action) {
      // ================================================================
      // e-Factura: refresh OAuth2 token
      // ================================================================
      case 'refresh_token': {
        if (!dealershipId) return jsonResponse({ error: 'dealershipId required' }, 400);

        // `anaf_client_id` nu e secret şi a rămas în setări; celelalte două sunt
        // în `dealership_spv_credentials`, unde numai service_role poate citi.
        const [{ data: settings, error: settingsErr }, { data: cred }] = await Promise.all([
          supabaseAdmin
            .from('dealership_settings')
            .select('anaf_client_id')
            .eq('dealership_id', dealershipId)
            .single(),
          supabaseAdmin
            .from('dealership_spv_credentials')
            .select('anaf_client_secret, anaf_refresh_token')
            .eq('dealership_id', dealershipId)
            .maybeSingle(),
        ]);

        if (settingsErr || !settings) {
          return jsonResponse({ error: 'Settings not found' }, 404);
        }

        if (!cred?.anaf_refresh_token || !settings.anaf_client_id || !cred.anaf_client_secret) {
          return jsonResponse(
            { error: 'OAuth2 credentials incomplete. Re-authenticate with ANAF.' },
            400
          );
        }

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

        if (!tokenResponse.ok) {
          const errText = await tokenResponse.text();
          console.error('ANAF token refresh failed:', errText);
          return jsonResponse({ error: 'Token refresh failed', details: errText }, 502);
        }

        const tokenData = await tokenResponse.json();
        const now = new Date();
        const expiresAt = new Date(now.getTime() + (tokenData.expires_in ?? 3600) * 1000);

        const secretePayload: Record<string, unknown> = {
          dealership_id: dealershipId,
          spv_token: tokenData.access_token,
          updated_at: now.toISOString(),
        };
        if (tokenData.refresh_token) {
          secretePayload.anaf_refresh_token = tokenData.refresh_token;
        }

        const [{ error: secreteErr }, { error: updateErr }] = await Promise.all([
          supabaseAdmin
            .from('dealership_spv_credentials')
            .upsert(secretePayload, { onConflict: 'dealership_id' }),
          supabaseAdmin
            .from('dealership_settings')
            .update({
              spv_token_saved_at: now.toISOString(),
              spv_token_expires_at: expiresAt.toISOString(),
            })
            .eq('dealership_id', dealershipId),
        ]);

        if (secreteErr || updateErr) {
          console.error('Failed to save refreshed tokens:', secreteErr ?? updateErr);
          return jsonResponse({ error: 'Failed to save tokens' }, 500);
        }

        result = { success: true, expires_at: expiresAt.toISOString() };
        break;
      }

      // ================================================================
      // e-Factura: upload invoice XML
      // ================================================================
      case 'upload': {
        const creds = await credentialeSpv();
        if (!creds) return jsonResponse({ error: 'SPV token not configured' }, 400);
        const base = creds.testMode ? ANAF_EFACTURA_TEST : ANAF_EFACTURA_PROD;
        const response = await fetch(`${base}/upload?standard=UBL&cif=${cuiDealer}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/xml',
            Authorization: `Bearer ${creds.token}`,
          },
          body: xml,
        });
        const textUpload = await response.text();
        result = citesteRaspunsulAnaf(textUpload);
        if (!response.ok && (result as { errors: string[] }).errors.length === 0) {
          (result as Record<string, unknown>).errors = [`ANAF a răspuns ${response.status}`];
          (result as Record<string, unknown>).ok = false;
        }
        break;
      }

      // ================================================================
      // e-Factura: check upload status
      // ================================================================
      case 'status': {
        const creds = await credentialeSpv();
        if (!creds) return jsonResponse({ error: 'SPV token not configured' }, 400);
        const base = creds.testMode ? ANAF_EFACTURA_TEST : ANAF_EFACTURA_PROD;
        const response = await fetch(`${base}/stareMesaj?id_incarcare=${indexIncarcare}`, {
          headers: { Authorization: `Bearer ${creds.token}` },
        });
        const stareRaspuns = citesteRaspunsulAnaf(await response.text()) as {
          stare: string | null;
          id_descarcare: string | null;
          errors: string[];
        };

        /* ── Motivul unei respingeri ÎNTÂRZIATE ──────────────────────────
         *
         * La trimitere, ANAF spune pe loc ce e greşit. Dar poate respinge şi
         * mai târziu, după ce a apucat să răspundă „am primit" — iar atunci
         * `stareMesaj` dă doar cuvântul `nok`. Motivul stă într-o arhivă
         * separată, pe care trebuie s-o ceri.
         *
         * Fără pasul ăsta, dealerul rămâne cu „ANAF a respins factura" şi
         * atât — pe un document cu număr fiscal deja consumat, care nu se
         * poate lăsa cu goluri. Un „nu" fără motiv nu e o informaţie, e o
         * fundătură: nu ştie ce să repare şi nici măcar dacă e vina lui.
         *
         * Se cere DOAR la respingere. Pe o factură acceptată n-ar aduce nimic
         * şi ar consuma degeaba din cele 10 descărcări pe zi pe care le
         * permite ANAF pentru un mesaj.
         */
        if (stareRaspuns.stare === 'nok' && stareRaspuns.id_descarcare) {
          try {
            const arh = await fetch(`${base}/descarcare?id=${stareRaspuns.id_descarcare}`, {
              headers: { Authorization: `Bearer ${creds.token}` },
            });
            if (arh.ok) {
              const octeti = new Uint8Array(await arh.arrayBuffer());
              if (octeti.byteLength <= 10 * 1024 * 1024) {
                const fisiere = unzipSync(octeti);
                /* Aici NU căutăm o factură, ci antetul cu erori — deci se
                   citeşte orice XML care nu e semnătura. */
                for (const nume of Object.keys(fisiere)) {
                  if (!nume.toLowerCase().endsWith('.xml')) continue;
                  if (/semnatura|signature/i.test(nume)) continue;
                  const motive = citesteRaspunsulAnaf(strFromU8(fisiere[nume])) as {
                    errors: string[];
                  };
                  if (motive.errors.length > 0) {
                    stareRaspuns.errors = motive.errors;
                    break;
                  }
                }
              }
            }
          } catch (e) {
            /* Motivul lipseşte, dar respingerea rămâne adevărată. Se spune pe
               faţă că n-am putut afla de ce, în loc să tăcem. */
            console.error('Nu am putut citi motivul respingerii', e);
            stareRaspuns.errors = [
              'ANAF a respins factura, dar motivul nu a putut fi descărcat. Încearcă din nou.',
            ];
          }
        }

        result = stareRaspuns;
        break;
      }

      // ================================================================
      // e-Factura: download response ZIP
      // ================================================================
      case 'download': {
        const creds = await credentialeSpv();
        if (!creds) return jsonResponse({ error: 'SPV token not configured' }, 400);
        const base = creds.testMode ? ANAF_EFACTURA_TEST : ANAF_EFACTURA_PROD;
        const response = await fetch(`${base}/descarcare?id=${idDescarcare}`, {
          headers: { Authorization: `Bearer ${creds.token}` },
        });
        if (!response.ok) {
          const errText = await response.text().catch(() => 'Unknown error');
          return jsonResponse(
            { error: 'ANAF download failed', status: response.status, details: errText },
            502
          );
        }
        const contentType = response.headers.get('Content-Type') || '';
        if (!contentType.includes('zip') && !contentType.includes('octet-stream')) {
          const errText = await response.text().catch(() => 'Unexpected response');
          return jsonResponse({ error: 'ANAF returned non-ZIP response', details: errText }, 502);
        }
        const blob = await response.arrayBuffer();
        return new Response(blob, {
          headers: {
            ...getCorsHeaders(req),
            'Content-Type': 'application/zip',
            'Content-Disposition': `attachment; filename="anaf_response_${idDescarcare}.zip"`,
          },
        });
      }

      // ================================================================
      // e-Factura: list messages from SPV (listaMesajeFactura)
      // ================================================================
      case 'list_messages': {
        if (!cuiDealer)
          return jsonResponse({ error: 'Dealershipul nu are CUI completat în setări' }, 400);

        const days = zile ?? 30;
        const creds = await credentialeSpv();
        if (!creds) return jsonResponse({ error: 'SPV token not configured' }, 400);
        const spvToken = creds.token;

        const base = creds.testMode ? ANAF_EFACTURA_TEST : ANAF_EFACTURA_PROD;
        let url = `${base}/listaMesajeFactura?zile=${days}&cif=${cuiDealer}`;
        if (filtru) url += `&filtru=${filtru}`;

        const response = await fetch(url, {
          headers: { Authorization: `Bearer ${spvToken}` },
        });

        if (!response.ok) {
          const errText = await response.text();
          return jsonResponse(
            { error: 'ANAF API error', status: response.status, details: errText },
            502
          );
        }

        result = await response.json();
        break;
      }

      // ================================================================
      // SPV Inbox Sync: fetch messages and store in received_invoices
      // Called by pg_cron or manually from UI
      // ================================================================
      case 'sync_inbox': {
        if (!dealershipId && !isCronCall) {
          return jsonResponse({ error: 'dealershipId required' }, 400);
        }

        // For cron calls, sync ALL dealerships with active OAuth2
        const dealershipIds: string[] = [];

        if (isCronCall) {
          // Cine are token se află acum din tabela de credenţiale, nu din setări.
          const { data: allCreds } = await supabaseAdmin
            .from('dealership_spv_credentials')
            .select('dealership_id')
            .not('spv_token', 'is', null);

          if (allCreds) {
            for (const s of allCreds) {
              dealershipIds.push(s.dealership_id);
            }
          }
        } else {
          dealershipIds.push(dealershipId);
        }

        const days = zile ?? 7;
        const syncResults: Array<{ dealership_id: string; synced: number; errors: string[] }> = [];

        for (const dId of dealershipIds) {
          const errors: string[] = [];
          let synced = 0;

          try {
            // Get token and CUI for this dealership
            const creds = await getSpvToken(supabaseAdmin, dId);
            if (!creds) {
              errors.push('No SPV token');
              syncResults.push({ dealership_id: dId, synced, errors });
              continue;
            }

            const { data: dealership } = await supabaseAdmin
              .from('dealerships')
              .select('cui')
              .eq('id', dId)
              .single();

            if (!dealership?.cui) {
              errors.push('No CUI configured');
              syncResults.push({ dealership_id: dId, synced, errors });
              continue;
            }

            const base = creds.testMode ? ANAF_EFACTURA_TEST : ANAF_EFACTURA_PROD;
            // Fetch received invoices (filtru=P)
            const listUrl = `${base}/listaMesajeFactura?zile=${days}&cif=${dealership.cui}&filtru=P`;
            const listResponse = await fetch(listUrl, {
              headers: { Authorization: `Bearer ${creds.token}` },
            });

            if (!listResponse.ok) {
              errors.push(`ANAF API error: ${listResponse.status}`);
              syncResults.push({ dealership_id: dId, synced, errors });
              continue;
            }

            const messages = await listResponse.json();

            // ANAF returns { mesaje: [...] } or { eroare: "..." }
            const messageList = messages?.mesaje || messages;
            if (!Array.isArray(messageList)) {
              if (messages?.eroare) {
                errors.push(`ANAF: ${messages.eroare}`);
              }
              syncResults.push({ dealership_id: dId, synced, errors });
              continue;
            }

            // Bulk upsert all messages into received_invoices
            const records = messageList.map((msg: Record<string, unknown>) => ({
              dealership_id: dId,
              anaf_message_id: String(msg.id),
              anaf_upload_index: msg.id_solicitare ? String(msg.id_solicitare) : null,
              message_type: (msg.tip as string) || 'FACTURA PRIMITA',
              message_details: (msg.detalii as string) || null,
              sender_cui: msg.cif_emitent ? String(msg.cif_emitent) : null,
              receiver_cui: msg.cif_beneficiar ? String(msg.cif_beneficiar) : null,
              anaf_created_at: momentulAnaf(msg.data_creare),
            }));

            /* Scrierea se face pe pachete mici, nu într-un bloc.
             *
             * ANAF trimite şi etichete pe care baza le-ar putea refuza, iar cu
             * o singură scriere în bloc UN rând stricat anula TOATE facturile
             * din sincronizarea aceea. Ca şi cum ai refuza tot coşul fiindcă un
             * cod de bare nu se scanează.
             *
             * Pe pachete de 20, o problemă costă cel mult 20 de rânduri, iar
             * eroarea spune care pachet — nu „a picat tot". */
            const MARIME_PACHET = 20;
            for (let i = 0; i < records.length; i += MARIME_PACHET) {
              const pachet = records.slice(i, i + MARIME_PACHET);
              const { error: upsertErr } = await supabaseAdmin
                .from('received_invoices')
                .upsert(pachet, { onConflict: 'dealership_id,anaf_message_id' });
              if (upsertErr) {
                errors.push(`Scriere mesaje ${i + 1}-${i + pachet.length}: ${upsertErr.message}`);
              } else {
                synced += pachet.length;
              }
            }

            /* ── Faza a doua: citirea facturilor, nu doar a antetelor ──────
             *
             * Lista de la ANAF spune doar CINE ţi-a trimis ceva şi CÂND. Ca să
             * ştii ce scrie pe factură — furnizor, număr, sume — trebuie cerută
             * arhiva fiecărui mesaj şi desfăcută. De asta coloanele erau goale.
             *
             * Se citesc doar rândurile NECITITE încă (`invoice_number` gol) şi
             * cel mult 15 pe rulare: o funcţie de margine are timp limitat, iar
             * cronul trece zilnic — restul se prind la următoarea tură. Mai bine
             * 15 citite sigur decât 200 începute şi tăiate la jumătate.
             */
            /* Filtrul e `xml_storage_path`, NU `invoice_number`.
             *
             * ANAF limitează la 10 descărcări pe zi pentru un anumit mesaj, iar
             * „ignorarea repetată poate duce la blocarea accesului la API".
             * Dacă am filtra după numărul facturii, un mesaj pe care nu-l putem
             * citi (arhivă de erori, XML care nu e factură) ar fi re-descărcat
             * la fiecare rulare, degeaba, până la blocare.
             *
             * Cu XML-ul salvat drept semn, fiecare mesaj se descarcă O DATĂ.
             * Dacă mâine îmbunătăţim cititorul, re-citim din Storage — fără să
             * mai atingem ANAF. */
            const { data: necitite } = await supabaseAdmin
              .from('received_invoices')
              .select('id, anaf_message_id')
              .eq('dealership_id', dId)
              .is('xml_storage_path', null)
              .order('anaf_created_at', { ascending: true, nullsFirst: false })
              .limit(15);

            for (const rand of necitite ?? []) {
              try {
                const arhivaResp = await fetch(`${base}/descarcare?id=${rand.anaf_message_id}`, {
                  headers: { Authorization: `Bearer ${creds.token}` },
                });
                if (!arhivaResp.ok) {
                  errors.push(`Descărcare ${rand.anaf_message_id}: ${arhivaResp.status}`);
                  continue;
                }

                const octeti = new Uint8Array(await arhivaResp.arrayBuffer());

                /* `unzipSync` ţine tot în memorie. O arhivă anormal de mare —
                   greşeală de-a cuiva sau arhivă-bombă — ar doborî funcţia
                   pentru toţi. O factură electronică are zeci de kiloocteţi;
                   10 MB e deja de o mie de ori mai mult. */
                if (octeti.byteLength > 10 * 1024 * 1024) {
                  const motiv = `Arhivă prea mare (${Math.round(octeti.byteLength / 1024)} kB)`;
                  errors.push(`${rand.anaf_message_id}: ${motiv}`);
                  await supabaseAdmin
                    .from('received_invoices')
                    .update({ status: 'error', import_error: motiv })
                    .eq('id', rand.id);
                  continue;
                }

                const fisiere = unzipSync(octeti);
                const numeFactura = alegeFacturaDinArhiva(fisiere);
                if (!numeFactura) {
                  /* Se întâmplă legitim: la mesajele „ERORI FACTURA" arhiva
                     conţine un antet cu erori, nu o factură. Rândul rămâne, cu
                     datele reale din listă, şi spune de ce n-are restul. */
                  const motiv = 'Arhiva nu conţine o factură UBL (probabil mesaj de erori)';
                  errors.push(`${rand.anaf_message_id}: ${motiv}`);
                  await supabaseAdmin
                    .from('received_invoices')
                    .update({ status: 'error', import_error: motiv })
                    .eq('id', rand.id);
                  continue;
                }

                const xmlFactura = strFromU8(fisiere[numeFactura]);
                const campuri = citesteFacturaPrimita(xmlFactura);

                /* XML-ul se păstrează ÎNTOTDEAUNA, chiar dacă n-am putut citi
                   toate câmpurile: e documentul fiscal primit, iar dacă mâine
                   îmbunătăţim cititorul, sursa trebuie să fie încă acolo. */
                const caleXml = `${dId}/primite/${rand.anaf_message_id}.xml`;
                await supabaseAdmin.storage
                  .from('efactura-xml')
                  .upload(caleXml, new Blob([xmlFactura], { type: 'application/xml' }), {
                    contentType: 'application/xml',
                    upsert: true,
                  });

                /* Sigiliul ANAF se păstrează lângă factură, la o cale
                   previzibilă — e dovada că documentul e autentic, şi nu mai
                   poate fi cerut a doua oară fără să consumi din cele 10
                   descărcări pe zi. Nu cere coloană: se deduce din calea
                   facturii. */
                const numeSemnatura = Object.keys(fisiere).find((n) =>
                  /semnatura|signature/i.test(n)
                );
                if (numeSemnatura) {
                  await supabaseAdmin.storage
                    .from('efactura-xml')
                    .upload(
                      `${dId}/primite/semnatura_${rand.anaf_message_id}.xml`,
                      new Blob([strFromU8(fisiere[numeSemnatura])], { type: 'application/xml' }),
                      { contentType: 'application/xml', upsert: true }
                    );
                }

                await supabaseAdmin
                  .from('received_invoices')
                  .update({
                    ...campuri,
                    xml_storage_path: caleXml,
                    downloaded_at: new Date().toISOString(),
                    processed_at: campuri.invoice_number ? new Date().toISOString() : null,
                  })
                  .eq('id', rand.id);
              } catch (e) {
                errors.push(`Citire ${rand.anaf_message_id}: ${e.message}`);
                await supabaseAdmin
                  .from('received_invoices')
                  .update({ status: 'error', import_error: String(e.message).slice(0, 500) })
                  .eq('id', rand.id);
              }
            }

            // Update last sync time
            await supabaseAdmin
              .from('dealership_settings')
              .update({
                spv_last_synced_at: new Date().toISOString(),
                spv_last_sync_count: synced,
              })
              .eq('dealership_id', dId);
          } catch (e) {
            errors.push(`Exception: ${e.message}`);
          }

          syncResults.push({ dealership_id: dId, synced, errors });
        }

        result = { success: true, results: syncResults };
        break;
      }

      // ================================================================
      // e-Transport: upload declaration XML
      // ================================================================
      case 'etransport_upload': {
        if (!cuiDealer || !xml)
          return jsonResponse({ error: 'Lipseşte CUI-ul dealershipului sau XML-ul' }, 400);

        const creds = await credentialeSpv();
        if (!creds) return jsonResponse({ error: 'SPV token not configured' }, 400);
        const spvToken = creds.token;

        const base = creds.testMode ? ANAF_ETRANSPORT_TEST : ANAF_ETRANSPORT_PROD;
        const response = await fetch(`${base}/upload/ETRANSPORT/${cuiDealer}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/xml',
            Authorization: `Bearer ${spvToken}`,
          },
          body: xml,
        });
        result = await response.json();
        break;
      }

      // ================================================================
      // e-Transport: check declaration status
      // ================================================================
      case 'etransport_status': {
        if (!indexIncarcare) return jsonResponse({ error: 'indexIncarcare required' }, 400);

        const creds = await credentialeSpv();
        if (!creds) return jsonResponse({ error: 'SPV token not configured' }, 400);
        const spvToken = creds.token;

        const base = creds.testMode ? ANAF_ETRANSPORT_TEST : ANAF_ETRANSPORT_PROD;
        const response = await fetch(`${base}/stareMesaj?id_incarcare=${indexIncarcare}`, {
          headers: { Authorization: `Bearer ${spvToken}` },
        });
        result = await response.json();
        break;
      }

      // ================================================================
      // e-Transport: list declarations
      // ================================================================
      case 'etransport_list': {
        if (!cuiDealer)
          return jsonResponse({ error: 'Dealershipul nu are CUI completat în setări' }, 400);

        const creds = await credentialeSpv();
        if (!creds) return jsonResponse({ error: 'SPV token not configured' }, 400);
        const spvToken = creds.token;

        const days = zile ?? 30;
        const base = creds.testMode ? ANAF_ETRANSPORT_TEST : ANAF_ETRANSPORT_PROD;
        const response = await fetch(`${base}/lista/${days}/${cuiDealer}`, {
          headers: { Authorization: `Bearer ${spvToken}` },
        });
        result = await response.json();
        break;
      }

      // ================================================================
      // Test connection: lightweight check using listaMesajeFactura
      // ================================================================
      case 'test_connection': {
        if (!dealershipId) return jsonResponse({ error: 'dealershipId required' }, 400);

        const creds = await getSpvToken(supabaseAdmin, dealershipId);
        if (!creds) {
          return jsonResponse({ error: 'Token SPV nu este configurat.', connected: false });
        }

        // Get CUI from dealership
        const { data: dealershipData, error: dealershipErr } = await supabaseAdmin
          .from('dealerships')
          .select('cui')
          .eq('id', dealershipId)
          .single();

        if (dealershipErr) {
          return jsonResponse({
            error: 'Eroare la verificarea dealership-ului.',
            connected: false,
          });
        }
        if (!dealershipData?.cui) {
          return jsonResponse({
            error: 'CUI necompletat în setările firmei. Mergi la Setări → Firmă.',
            connected: false,
          });
        }

        // Use ANAF's dedicated TestOauth endpoint — lightweight token validation
        const testUrl = 'https://api.anaf.ro/TestOauth/jaxrs/hello?name=PrimkronCRM';

        const testResponse = await fetch(testUrl, {
          headers: { Authorization: `Bearer ${creds.token}` },
        });

        if (!testResponse.ok) {
          const errText = await testResponse.text().catch(() => '');
          const friendlyErrors: Record<number, string> = {
            401: 'Token SPV invalid sau expirat. Generează un token nou din portalul ANAF. Dacă problema persistă, contactează suportul Primkron.',
            403: 'Acces interzis. Verifică permisiunile aplicației în portalul SPV. Dacă tokenul e corect, contactează suportul Primkron.',
            429: 'Prea multe cereri către ANAF. Încearcă din nou în câteva minute.',
            500: 'Serverul ANAF nu răspunde momentan. Încearcă mai târziu.',
            503: 'Serviciul ANAF e temporar indisponibil. Încearcă mai târziu.',
          };
          return jsonResponse({
            connected: false,
            error:
              friendlyErrors[testResponse.status] || `Eroare ANAF (cod ${testResponse.status})`,
            details: errText,
            testMode: creds.testMode,
          });
        }

        // TestOauth returns 200 with text body if token is valid
        result = {
          connected: true,
          testMode: creds.testMode,
          cui: dealershipData.cui,
        };
        break;
      }

      default:
        return jsonResponse({ error: 'Invalid action' }, 400);
    }

    return jsonResponse(result);
  } catch (error) {
    return jsonResponse({ error: error.message }, 500);
  }
});
