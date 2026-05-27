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

// Map ANAF county names to standard Romanian county names
const COUNTY_MAP: Record<string, string> = {
  alba: 'Alba',
  arad: 'Arad',
  arges: 'Argeș',
  bacau: 'Bacău',
  bihor: 'Bihor',
  'bistrita-nasaud': 'Bistrița-Năsăud',
  botosani: 'Botoșani',
  brasov: 'Brașov',
  braila: 'Brăila',
  bucuresti: 'București',
  'municipiul bucuresti': 'București',
  buzau: 'Buzău',
  'caras-severin': 'Caraș-Severin',
  calarasi: 'Călărași',
  cluj: 'Cluj',
  constanta: 'Constanța',
  covasna: 'Covasna',
  dambovita: 'Dâmbovița',
  dolj: 'Dolj',
  galati: 'Galați',
  giurgiu: 'Giurgiu',
  gorj: 'Gorj',
  harghita: 'Harghita',
  hunedoara: 'Hunedoara',
  ialomita: 'Ialomița',
  iasi: 'Iași',
  ilfov: 'Ilfov',
  maramures: 'Maramureș',
  mehedinti: 'Mehedinți',
  mures: 'Mureș',
  neamt: 'Neamț',
  olt: 'Olt',
  prahova: 'Prahova',
  'satu mare': 'Satu Mare',
  salaj: 'Sălaj',
  sibiu: 'Sibiu',
  suceava: 'Suceava',
  teleorman: 'Teleorman',
  timis: 'Timiș',
  tulcea: 'Tulcea',
  vaslui: 'Vaslui',
  valcea: 'Vâlcea',
  vrancea: 'Vrancea',
};

function normalize(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/municipiul\s*/i, '')
    .replace(/judetul\s*/i, '')
    .trim();
}

function matchCounty(anafCounty: string): string {
  const normalized = normalize(anafCounty);
  return COUNTY_MAP[normalized] || '';
}

function capitalize(str: string): string {
  return str
    .toLowerCase()
    .split(' ')
    .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

// --- Rate limiting (in-memory, per-isolate) ---
// Deno Deploy isolates persist between requests, so Map works as a short-lived cache.
// Each isolate has its own map — this is "best effort" rate limiting, not global.
// For stricter limits, use a DB or KV store.
const RATE_LIMIT_WINDOW_MS = 60_000; // 1 minute
const RATE_LIMIT_MAX_REQUESTS = 10; // max 10 lookups per IP per minute

const rateLimitMap = new Map<string, { count: number; windowStart: number }>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    // New window
    rateLimitMap.set(ip, { count: 1, windowStart: now });
    return false;
  }

  entry.count++;
  if (entry.count > RATE_LIMIT_MAX_REQUESTS) {
    return true;
  }
  return false;
}

// Periodic cleanup to prevent memory leak (every 5 min, remove stale entries)
setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of rateLimitMap) {
    if (now - entry.windowStart > RATE_LIMIT_WINDOW_MS * 2) {
      rateLimitMap.delete(ip);
    }
  }
}, 5 * 60_000);

// Create Supabase client once at module level (reused across requests)
const _supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
const _serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
const _supabase =
  _supabaseUrl && _serviceRoleKey ? createClient(_supabaseUrl, _serviceRoleKey) : null;

/** Query onrc_companies table with timeout */
async function lookupOnrc(cui: string, timeoutMs = 2_000): Promise<Record<string, unknown> | null> {
  if (!_supabase) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY for ONRC lookup');
    return null;
  }

  const start = Date.now();
  try {
    const result = await Promise.race([
      _supabase
        .from('onrc_companies')
        .select(
          'denumire,cod_inmatriculare,judet,localitate,strada,numar,bloc,cod_postal,completare'
        )
        .eq('cui', parseInt(cui, 10))
        .single(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('ONRC timeout')), timeoutMs)
      ),
    ]);

    const { data, error } = result as { data: Record<string, string> | null; error: unknown };
    console.log(`ONRC query took ${Date.now() - start}ms`);

    if (error || !data) {
      return null;
    }

    // Build address from ONRC fields
    const addressParts: string[] = [];
    if (data.strada) addressParts.push(data.strada);
    if (data.numar) addressParts.push(`Nr. ${data.numar}`);
    if (data.bloc) addressParts.push(`Bl. ${data.bloc}`);
    if (data.completare) addressParts.push(data.completare);
    const address = addressParts.join(', ');

    const county = data.judet ? matchCounty(data.judet) : '';
    const city = data.localitate ? capitalize(data.localitate) : '';

    return {
      found: true,
      source: 'onrc',
      company_name: data.denumire || '',
      cui: cui,
      reg_commerce: data.cod_inmatriculare || '',
      vat_payer: false,
      address: address,
      city: city,
      county: county,
      phone: '',
      email: '',
      postal_code: data.cod_postal || '',
    };
  } catch (err) {
    console.log(`ONRC lookup failed after ${Date.now() - start}ms:`, err);
    return null;
  }
}

/** Check cui_cache table for a recent result (max 30 days old) */
async function lookupCache(cui: string): Promise<Record<string, unknown> | null> {
  if (!_supabase) return null;
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await _supabase
      .from('cui_cache')
      .select('result')
      .eq('cui', cui)
      .gte('cached_at', thirtyDaysAgo)
      .single();
    if (error || !data) return null;
    return data.result as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Fallback: lista-firme.info (free, no API key) — used only when ANAF+ONRC both fail */
async function fetchListaFirme(
  cui: string,
  timeoutMs = 3_000
): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`https://lista-firme.info/api/v1/info?cui=${cui}`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !data.name) return null;

    const addr = data.address || {};
    const addressParts: string[] = [];
    if (addr.street) addressParts.push(addr.street);
    if (addr.number) addressParts.push(`Nr. ${addr.number}`);
    if (addr.additional_notes) addressParts.push(addr.additional_notes);

    return {
      found: true,
      source: 'lista_firme',
      company_name: data.name || '',
      cui: String(data.cui || cui),
      reg_commerce: data.reg_com || '',
      vat_payer: false,
      address: addressParts.join(', '),
      city: addr.city ? capitalize(addr.city) : '',
      county: addr.county ? matchCounty(addr.county) : '',
      phone: '',
      email: '',
      postal_code: addr.postal_code || '',
    };
  } catch {
    clearTimeout(timer);
    return null;
  }
}

/** Save result to cui_cache (upsert) */
async function saveCache(cui: string, result: Record<string, unknown>): Promise<void> {
  if (!_supabase) return;
  try {
    await _supabase
      .from('cui_cache')
      .upsert({ cui, result, cached_at: new Date().toISOString() }, { onConflict: 'cui' });
  } catch {
    // Cache save is best-effort, don't block response
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    const body = await req.json();

    // Warm-up ping: respond instantly without auth or DB/API calls
    if (body.ping) {
      return new Response(JSON.stringify({ pong: true, ts: Date.now() }), {
        status: 200,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Validate authorization — caller must be authenticated
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Nu ești autorizat' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.replace('Bearer ', '');
    const { data: userData, error: authError } = await userClient.auth.getUser(token);

    if (authError || !userData?.user) {
      return new Response(JSON.stringify({ error: 'Token invalid' }), {
        status: 401,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Rate limiting: max 10 CUI lookups per IP per minute
    const clientIp =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('cf-connecting-ip') ||
      'unknown';
    if (isRateLimited(clientIp)) {
      return new Response(
        JSON.stringify({ error: 'Prea multe cereri. Te rugăm să aștepți un minut.' }),
        {
          status: 429,
          headers: {
            ...getCorsHeaders(req),
            'Content-Type': 'application/json',
            'Retry-After': '60',
          },
        }
      );
    }

    const { cui } = body;

    if (!cui) {
      return new Response(JSON.stringify({ error: 'CUI este obligatoriu' }), {
        status: 400,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // Clean CUI: remove "RO" prefix and whitespace
    const cleanCui = String(cui).replace(/^RO/i, '').replace(/\s/g, '').trim();

    if (!/^\d{6,10}$/.test(cleanCui)) {
      return new Response(
        JSON.stringify({ error: 'CUI invalid. Trebuie să conțină 6-10 cifre.' }),
        { status: 400, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
      );
    }

    // --- Check cache first (instant, <50ms) ---
    const cached = await lookupCache(cleanCui);
    if (cached?.found) {
      console.log(`Cache HIT for CUI ${cleanCui}`);
      return new Response(JSON.stringify({ ...cached, source: `${cached.source}_cached` }), {
        status: 200,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // --- Strategy: ONRC + ANAF in PARALLEL ---
    // Both run simultaneously. ANAF preferred (has VAT + phone).
    // ONRC timeout: 2s, ANAF timeout: 4s.
    const totalStart = Date.now();

    function parseAnafResponse(raw: Record<string, unknown>): Record<string, unknown> | null {
      const found = (raw as { found?: unknown[] }).found;
      if (!found || found.length === 0) return null;

      const company = found[0] as Record<string, Record<string, string | boolean>>;
      const gen = company.date_generale || {};
      const sede = company.adresa_sediu_social || {};
      const vatInfo = company.inregistrare_scop_Tva || {};

      const addressParts: string[] = [];
      const strada = (sede.sdenumire_Strada || '').toString().trim();
      if (strada) addressParts.push(strada);
      if (sede.snumar_Strada) addressParts.push(`Nr. ${sede.snumar_Strada}`);
      if (sede.sdetalii_Adresa) addressParts.push(String(sede.sdetalii_Adresa));

      const cuiFormatted = vatInfo.scpTVA ? `RO${cleanCui}` : cleanCui;
      const phone = (gen.telefon || '').toString().replace(/[^0-9+]/g, '');

      return {
        found: true,
        source: 'anaf',
        company_name: gen.denumire || '',
        cui: cuiFormatted,
        reg_commerce: gen.nrRegCom || '',
        vat_payer: vatInfo.scpTVA || false,
        address: addressParts.join(', '),
        city: sede.sdenumire_Localitate ? capitalize(String(sede.sdenumire_Localitate)) : '',
        county: sede.sdenumire_Judet ? matchCounty(String(sede.sdenumire_Judet)) : '',
        phone: phone,
        email: '',
        postal_code: sede.scod_Postal || '',
      };
    }

    async function fetchAnaf(deadlineMs: number): Promise<Record<string, unknown> | null> {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), deadlineMs);
      try {
        const today = new Date().toISOString().split('T')[0];
        const res = await fetch('https://webservicesp.anaf.ro/api/PlatitorTvaRest/v9/tva', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify([{ cui: parseInt(cleanCui, 10), data: today }]),
          signal: controller.signal,
        });
        clearTimeout(timer);
        if (!res.ok) return null;
        return await res.json();
      } catch {
        clearTimeout(timer);
        return null;
      }
    }

    // Launch ONRC + ANAF in parallel
    const [onrcResult, anafResult] = await Promise.allSettled([
      lookupOnrc(cleanCui, 2_000),
      fetchAnaf(4_000),
    ]);

    const onrcData = onrcResult.status === 'fulfilled' ? onrcResult.value : null;
    const anafRaw = anafResult.status === 'fulfilled' ? anafResult.value : null;

    console.log(
      `Parallel lookup took ${Date.now() - totalStart}ms — ONRC: ${onrcResult.status}, ANAF: ${anafResult.status}`
    );

    // Prefer ANAF (richer data: VAT status, phone)
    if (anafRaw) {
      const parsed = parseAnafResponse(anafRaw);
      if (parsed) {
        saveCache(cleanCui, parsed); // fire-and-forget
        return new Response(JSON.stringify(parsed), {
          status: 200,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });
      }
    }

    // Fallback to ONRC
    if (onrcData) {
      saveCache(cleanCui, onrcData); // fire-and-forget
      return new Response(JSON.stringify(onrcData), {
        status: 200,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // ANAF + ONRC both failed → try lista-firme.info as last resort
    if (!onrcData) {
      console.log('ANAF+ONRC both failed, trying lista-firme.info fallback...');
      const listaFirmeData = await fetchListaFirme(cleanCui, 3_000);
      if (listaFirmeData) {
        saveCache(cleanCui, listaFirmeData);
        return new Response(JSON.stringify(listaFirmeData), {
          status: 200,
          headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });
      }
    }

    // ANAF responded but CUI not found in any source
    if (anafRaw) {
      return new Response(JSON.stringify({ found: false, error: 'CUI-ul nu a fost găsit.' }), {
        status: 200,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
      });
    }

    // All sources failed
    return new Response(
      JSON.stringify({
        found: false,
        error: 'Serviciul nu este disponibil. Te rugăm să completezi manual.',
      }),
      { status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' } }
    );
  } catch (_error) {
    return new Response(JSON.stringify({ error: 'Eroare la verificarea CUI-ului.' }), {
      status: 500,
      headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });
  }
});
