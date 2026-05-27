import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

const BNR_XML_URL = 'https://www.bnr.ro/nbrfxrates.xml';
const FALLBACK_RATE = 4.97;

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
  const isAllowed = ALLOWED_ORIGINS.includes(origin) || origin.endsWith('.trycloudflare.com');
  return {
    'Access-Control-Allow-Origin': isAllowed ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, sentry-trace, baggage',
  };
}

function jsonResponse(req: Request, data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
  });
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    const response = await fetch(BNR_XML_URL, {
      headers: { Accept: 'application/xml' },
    });

    if (!response.ok) {
      console.error('BNR fetch failed:', response.status);
      return jsonResponse(req, {
        rate: FALLBACK_RATE,
        date: new Date().toISOString().slice(0, 10),
        source: 'fallback',
      });
    }

    const xml = await response.text();

    // Parse EUR rate from XML: <Rate currency="EUR">X.XXXX</Rate>
    const match = xml.match(/<Rate\s+currency="EUR"[^>]*>([^<]+)<\/Rate>/);

    if (!match?.[1]) {
      console.error('Could not parse EUR rate from BNR XML');
      return jsonResponse(req, {
        rate: FALLBACK_RATE,
        date: new Date().toISOString().slice(0, 10),
        source: 'fallback',
      });
    }

    const rate = parseFloat(match[1]);
    if (isNaN(rate) || rate <= 0) {
      console.error('Invalid parsed rate:', match[1]);
      return jsonResponse(req, {
        rate: FALLBACK_RATE,
        date: new Date().toISOString().slice(0, 10),
        source: 'fallback',
      });
    }

    // Extract date from XML: <Cube date="YYYY-MM-DD">
    const dateMatch = xml.match(/<Cube\s+date="(\d{4}-\d{2}-\d{2})"/);
    const date = dateMatch?.[1] || new Date().toISOString().slice(0, 10);

    return jsonResponse(req, { rate, date, source: 'bnr' });
  } catch (error) {
    console.error('fetch-bnr-rate error:', error.message);
    return jsonResponse(req, {
      rate: FALLBACK_RATE,
      date: new Date().toISOString().slice(0, 10),
      source: 'fallback',
    });
  }
});
