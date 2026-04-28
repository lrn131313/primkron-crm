import { ImageResponse } from '@vercel/og';

export const config = {
  runtime: 'edge',
};

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;

const ORANGE = '#FF4500';
const SLATE_900 = '#0f172a';
const SLATE_500 = '#64748b';
const SLATE_100 = '#f1f5f9';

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
  dealership: { name: string };
}

interface ComparisonPayload {
  cars: Array<{
    make: string;
    model: string;
    year: number;
    primary_image_url?: string | null;
  }>;
  dealership: { name: string };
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
    return (await res.json()) ?? null;
  } catch {
    return null;
  }
}

function formatEur(n: number | null | undefined): string {
  if (n == null) return '';
  return new Intl.NumberFormat('ro-RO', { maximumFractionDigits: 0 }).format(n) + ' €';
}

function fallback(message: string) {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: SLATE_100,
        color: SLATE_900,
        fontSize: 48,
      }}
    >
      {message}
    </div>,
    { width: 1200, height: 630 }
  );
}

function carImage(payload: CarPayload) {
  const c = payload.car;
  const trim = c.trim ? ` ${c.trim}` : '';
  const title = `${c.make} ${c.model}${trim}`;
  const price = formatEur(c.list_price);
  const stats: string[] = [];
  if (c.mileage_km != null) stats.push(`${c.mileage_km.toLocaleString('ro-RO')} km`);
  if (c.fuel_type) stats.push(c.fuel_type);
  if (c.transmission) stats.push(c.transmission);
  if (c.year) stats.push(String(c.year));

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'row',
        background: 'white',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <div
        style={{
          width: 600,
          height: 630,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: SLATE_100,
          overflow: 'hidden',
        }}
      >
        {c.primary_image_url ? (
          <img
            src={c.primary_image_url}
            alt={title}
            width={600}
            height={630}
            style={{ objectFit: 'cover', width: 600, height: 630 }}
          />
        ) : (
          <div style={{ fontSize: 32, color: SLATE_500 }}>Vehicul</div>
        )}
      </div>
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '50px 50px 40px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 20, color: ORANGE, fontWeight: 700, letterSpacing: 2 }}>
            {payload.dealership?.name?.toUpperCase() || 'DEALER'}
          </div>
          <div
            style={{
              marginTop: 16,
              fontSize: 56,
              fontWeight: 800,
              color: SLATE_900,
              lineHeight: 1.05,
            }}
          >
            {title}
          </div>
          {price && (
            <div
              style={{
                marginTop: 24,
                display: 'flex',
                alignItems: 'center',
                background: ORANGE,
                color: 'white',
                padding: '12px 24px',
                fontSize: 40,
                fontWeight: 700,
                borderRadius: 8,
                alignSelf: 'flex-start',
              }}
            >
              {price}
            </div>
          )}
          {stats.length > 0 && (
            <div
              style={{
                marginTop: 28,
                display: 'flex',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              {stats.map((s) => (
                <div
                  key={s}
                  style={{
                    background: SLATE_100,
                    color: SLATE_900,
                    padding: '8px 16px',
                    borderRadius: 999,
                    fontSize: 22,
                  }}
                >
                  {s}
                </div>
              ))}
            </div>
          )}
        </div>
        <div style={{ fontSize: 18, color: SLATE_500 }}>Distribuit prin PrimKron</div>
      </div>
    </div>,
    { width: 1200, height: 630 }
  );
}

function comparisonImage(payload: ComparisonPayload) {
  const cars = payload.cars.slice(0, 2);
  while (cars.length < 2) cars.push({ make: '?', model: '', year: 0 });

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: 'white',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <div
        style={{
          padding: '32px 50px 0',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <div style={{ fontSize: 22, color: ORANGE, fontWeight: 700, letterSpacing: 2 }}>
          {payload.dealership?.name?.toUpperCase() || 'DEALER'}
        </div>
        <div style={{ fontSize: 22, color: SLATE_500 }}>COMPARAȚIE VEHICULE</div>
      </div>
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', position: 'relative' }}>
        {cars.map((c, idx) => (
          <div
            key={`${c.make}-${idx}`}
            style={{
              flex: 1,
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 24,
              padding: 32,
              background: idx === 0 ? 'white' : SLATE_100,
            }}
          >
            {c.primary_image_url ? (
              <img
                src={c.primary_image_url}
                alt={`${c.make} ${c.model}`}
                width={400}
                height={260}
                style={{ objectFit: 'cover', borderRadius: 12 }}
              />
            ) : (
              <div
                style={{
                  width: 400,
                  height: 260,
                  background: SLATE_100,
                  borderRadius: 12,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: SLATE_500,
                  fontSize: 28,
                }}
              >
                Vehicul
              </div>
            )}
            <div
              style={{
                fontSize: 36,
                fontWeight: 800,
                color: SLATE_900,
                textAlign: 'center',
                lineHeight: 1.1,
                display: 'flex',
              }}
            >
              {c.make} {c.model}
            </div>
            <div style={{ fontSize: 24, color: SLATE_500 }}>{c.year || ''}</div>
          </div>
        ))}
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            background: ORANGE,
            color: 'white',
            width: 80,
            height: 80,
            borderRadius: 999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 28,
            fontWeight: 800,
            boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
          }}
        >
          VS
        </div>
      </div>
      <div
        style={{
          padding: '20px 50px 28px',
          fontSize: 18,
          color: SLATE_500,
          textAlign: 'center',
          display: 'flex',
          justifyContent: 'center',
        }}
      >
        Distribuit prin PrimKron
      </div>
    </div>,
    { width: 1200, height: 630 }
  );
}

export default async function handler(req: Request) {
  const url = new URL(req.url);
  const type = url.searchParams.get('type');
  const token = url.searchParams.get('token');

  if (!token || (type !== 'car' && type !== 'comparison')) {
    return fallback('Link invalid');
  }

  if (type === 'car') {
    const data = await callRpc<CarPayload>('get_shared_car', { p_token: token });
    if (!data?.car) return fallback('Vehicul indisponibil');
    return carImage(data);
  }

  const data = await callRpc<ComparisonPayload>('get_shared_comparison', { p_token: token });
  if (!data?.cars?.length) return fallback('Comparație indisponibilă');
  return comparisonImage(data);
}
