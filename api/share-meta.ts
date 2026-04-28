import type { VercelRequest, VercelResponse } from '@vercel/node';

export const config = {
  maxDuration: 10,
};

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;

interface CarPayload {
  car: {
    make: string;
    model: string;
    year: number;
    trim?: string | null;
    list_price?: number | null;
    primary_image_url?: string | null;
    mileage_km?: number | null;
    fuel_type?: string | null;
    transmission?: string | null;
  };
  dealership: { name: string; phone?: string | null };
}

interface ComparisonPayload {
  cars: Array<{ make: string; model: string; year: number }>;
  dealership: { name: string };
  label?: string | null;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatEur(n: number | null | undefined): string {
  if (n == null) return '';
  return new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 }).format(n) + ' €';
}

async function callRpc<T>(fn: string, body: Record<string, unknown>): Promise<T | null> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data ?? null;
  } catch {
    return null;
  }
}

function renderHtml(args: {
  title: string;
  description: string;
  imageUrl: string;
  canonicalUrl: string;
  redirectUrl: string;
}): string {
  const { title, description, imageUrl, canonicalUrl, redirectUrl } = args;
  const t = escapeHtml(title);
  const d = escapeHtml(description);
  const img = escapeHtml(imageUrl);
  const url = escapeHtml(canonicalUrl);
  const redir = escapeHtml(redirectUrl);
  return `<!DOCTYPE html>
<html lang="ro">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${t}</title>
  <meta name="description" content="${d}" />
  <link rel="canonical" href="${url}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${t}" />
  <meta property="og:description" content="${d}" />
  <meta property="og:image" content="${img}" />
  <meta property="og:url" content="${url}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${t}" />
  <meta name="twitter:description" content="${d}" />
  <meta name="twitter:image" content="${img}" />
  <meta http-equiv="refresh" content="0; url=${redir}" />
</head>
<body>
  <p>Se redirecționează către <a href="${redir}">${redir}</a>...</p>
</body>
</html>`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const type = String(req.query.type || '');
  const token = String(req.query.token || '');
  const proto = (req.headers['x-forwarded-proto'] as string) || 'https';
  const host = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
  const origin = `${proto}://${host}`;

  if (!token || (type !== 'car' && type !== 'comparison')) {
    return res.status(400).send('Bad request');
  }

  const canonicalPath =
    type === 'car' ? `/partajare/masina/${token}` : `/partajare/comparare/${token}`;
  const canonicalUrl = `${origin}${canonicalPath}`;
  const ogImage = `${origin}/api/og?type=${type}&token=${encodeURIComponent(token)}`;

  let title = 'Vehicul partajat';
  let description = 'Vezi detaliile vehiculului partajat de dealer.';

  if (type === 'car') {
    const data = await callRpc<CarPayload>('get_shared_car', { p_token: token });
    if (data?.car) {
      const c = data.car;
      const trim = c.trim ? ` ${c.trim}` : '';
      title = `${c.make} ${c.model}${trim} (${c.year})`;
      const parts: string[] = [];
      if (c.list_price) parts.push(formatEur(c.list_price));
      if (c.mileage_km != null) parts.push(`${c.mileage_km.toLocaleString('ro-RO')} km`);
      if (c.fuel_type) parts.push(c.fuel_type);
      if (c.transmission) parts.push(c.transmission);
      description = parts.length > 0 ? parts.join(' · ') : (data.dealership?.name ?? '');
    }
  } else {
    const data = await callRpc<ComparisonPayload>('get_shared_comparison', { p_token: token });
    if (data?.cars?.length) {
      const carsLabel = data.cars.map((c) => `${c.make} ${c.model} (${c.year})`).join(' vs ');
      title = data.label || `Comparație: ${carsLabel}`;
      description = `Comparație vehicule pregătită de ${data.dealership?.name ?? 'dealer'}.`;
    }
  }

  const html = renderHtml({
    title,
    description,
    imageUrl: ogImage,
    canonicalUrl,
    redirectUrl: canonicalUrl,
  });

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=60');
  res.status(200).send(html);
}
