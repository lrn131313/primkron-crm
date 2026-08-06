import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';

/**
 * Cursul BNR euro→lei, pentru azi sau pentru o zi anume din trecut.
 *
 * Fără parametri întoarce cursul curent, ca până acum. Cu `?date=YYYY-MM-DD`
 * întoarce cursul valabil în ziua aia — de care e nevoie ca să înghețăm cursul
 * unei încasări la **data plății**, nu la ziua în care dealerul o introduce în
 * aplicație (oamenii înregistrează banii cu două-trei zile întârziere).
 *
 * Zilele nelucrătoare n-au curs propriu. Regula nu e „refuză", ci cea din
 * art. 290 Cod fiscal: „*ultimul* curs comunicat de BNR, valabil la data
 * exigibilității". O încasare de sâmbătă folosește cursul de vineri, iar
 * răspunsul spune în `date` cărei zile îi aparține de fapt cursul.
 *
 * `source: 'fallback'` marchează cursul scris de mână de mai jos, folosit când
 * BNR nu răspunde. Clientul îl REFUZĂ — un curs inventat arată exact ca unul
 * bun și ajunge în facturi. Se întoarce doar ca să poată fi recunoscut.
 */

// BNR a mutat fișierele de curs de pe `www.bnr.ro` pe `curs.bnr.ro`.
//
// Ce se vedea: în colțul de sus, unde scria „(1€ = 5,2513)", nu mai scria
// nimic, iar toate sumele în lei arătau „—". Aplicația nu greșise cifra; pur
// și simplu nu mai avea niciuna.
//
// Măsurat 6 aug 2026:
//   https://www.bnr.ro/nbrfxrates.xml   → 404, apoi redirect spre pagina de
//                                          start (deci nici măcar XML)
//   https://curs.bnr.ro/nbrfxrates.xml  → 200, EUR 5,2513, publicat 2026-08-06
//
// Structura fișierului e neschimbată (`DataSet/Header/Body/Cube/Rate`), deci
// se schimbă doar gazda. La fel și arhivele anuale, folosite pentru cursul unei
// zile din trecut.
const BNR_XML_URL = 'https://curs.bnr.ro/nbrfxrates.xml';
const arhivaAnuala = (an: number) => `https://curs.bnr.ro/files/xml/years/nbrfxrates${an}.xml`;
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

function raspunsDeRezerva(req: Request) {
  return jsonResponse(req, {
    rate: FALLBACK_RATE,
    date: new Date().toISOString().slice(0, 10),
    source: 'fallback',
  });
}

/**
 * Perechile (zi, curs euro) dintr-un XML BNR.
 *
 * Se cere explicit `currency="EUR"`: `HUF` vine cu `multiplier="100"`, iar în
 * arhivă `USD` stă uneori înaintea lui `EUR` în același `<Cube>`. O citire
 * lacomă ar lua prima cifră care iese.
 *
 * Geamăn cu `src/lib/money/cursIstoric.ts` — funcțiile edge nu pot importa din
 * `src/`, deci logica trăiește în două locuri. Cea din `src/` are testele.
 */
function citesteCuburi(xml: string): Array<{ date: string; eur: number }> {
  const cuburi: Array<{ date: string; eur: number }> = [];
  const tiparCub = /<Cube\s+date="(\d{4}-\d{2}-\d{2})"\s*>([\s\S]*?)<\/Cube>/g;
  let potrivire = tiparCub.exec(xml);
  while (potrivire !== null) {
    const [, data, continut] = potrivire;
    const euro = /<Rate\s+currency="EUR"\s*>([\d.]+)<\/Rate>/.exec(continut);
    if (euro) {
      const valoare = Number.parseFloat(euro[1]);
      if (Number.isFinite(valoare) && valoare > 0) cuburi.push({ date: data, eur: valoare });
    }
    potrivire = tiparCub.exec(xml);
  }
  return cuburi;
}

/** Cel mai recent curs publicat la sau înainte de `dataCeruta`. */
function alegeCursul(cuburi: Array<{ date: string; eur: number }>, dataCeruta: string) {
  let ales: { date: string; eur: number } | null = null;
  for (const cub of cuburi) {
    if (cub.date > dataCeruta) continue;
    if (ales === null || cub.date > ales.date) ales = cub;
  }
  return ales;
}

/** Cursul dintr-o zi anume, căutat în arhiva anului ei. */
async function cursulZilei(req: Request, dataCeruta: string) {
  const an = Number.parseInt(dataCeruta.slice(0, 4), 10);
  if (!Number.isInteger(an) || an < 2005 || an > new Date().getUTCFullYear()) {
    return jsonResponse(req, { error: 'Data cerută e în afara arhivei BNR.' }, 400);
  }

  const response = await fetch(arhivaAnuala(an), { headers: { Accept: 'application/xml' } });
  if (!response.ok) {
    console.error('BNR archive fetch failed:', an, response.status);
    return raspunsDeRezerva(req);
  }

  const ales = alegeCursul(citesteCuburi(await response.text()), dataCeruta);
  if (!ales) {
    // Nu există curs publicat până la data aia (de ex. 1 ianuarie). Mai bine
    // lipsă decât inventat: ecranul scrie „—", omul vede că nu se poate.
    return jsonResponse(req, { rate: null, date: null, source: 'bnr' });
  }
  return jsonResponse(req, { rate: ales.eur, date: ales.date, source: 'bnr' });
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }

  try {
    const dataCeruta = new URL(req.url).searchParams.get('date');
    if (dataCeruta) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dataCeruta)) {
        return jsonResponse(req, { error: 'Data se dă ca YYYY-MM-DD.' }, 400);
      }
      return await cursulZilei(req, dataCeruta);
    }

    const response = await fetch(BNR_XML_URL, { headers: { Accept: 'application/xml' } });
    if (!response.ok) {
      console.error('BNR fetch failed:', response.status);
      return raspunsDeRezerva(req);
    }

    const xml = await response.text();
    const match = xml.match(/<Rate\s+currency="EUR"[^>]*>([^<]+)<\/Rate>/);
    if (!match?.[1]) {
      console.error('Could not parse EUR rate from BNR XML');
      return raspunsDeRezerva(req);
    }

    const rate = Number.parseFloat(match[1]);
    if (Number.isNaN(rate) || rate <= 0) {
      console.error('Invalid parsed rate:', match[1]);
      return raspunsDeRezerva(req);
    }

    // Ziua cursului, nu ziua cererii: BNR publică pe la prânz, deci dimineața
    // ultimul `Cube` are data de ieri. Diferența contează pe un document.
    const dateMatch = xml.match(/<Cube\s+date="(\d{4}-\d{2}-\d{2})"/);
    const date = dateMatch?.[1] || new Date().toISOString().slice(0, 10);

    return jsonResponse(req, { rate, date, source: 'bnr' });
  } catch (error) {
    console.error('fetch-bnr-rate error:', error instanceof Error ? error.message : error);
    return raspunsDeRezerva(req);
  }
});
