import { describe, expect, it } from 'vitest';

// ---------------------------------------------------------------------------
// 1. CORS Allowlist Logic
// ---------------------------------------------------------------------------
// Mirrors the pattern used in Edge Functions (anaf-proxy, anaf-oauth-init, etc.)
const ALLOWED_ORIGINS = [
  'https://primkron.ro',
  'https://www.primkron.ro',
  'http://localhost:8080',
  'http://localhost:5173',
];

function resolveOrigin(origin: string | null | undefined): string {
  const o = origin || '';
  return ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0];
}

describe('CORS allowlist', () => {
  it('returns production origin for https://primkron.ro', () => {
    expect(resolveOrigin('https://primkron.ro')).toBe('https://primkron.ro');
  });

  it('returns www production origin for https://www.primkron.ro', () => {
    expect(resolveOrigin('https://www.primkron.ro')).toBe('https://www.primkron.ro');
  });

  it('returns localhost:8080 for dev origin', () => {
    expect(resolveOrigin('http://localhost:8080')).toBe('http://localhost:8080');
  });

  it('returns localhost:5173 for Vite origin', () => {
    expect(resolveOrigin('http://localhost:5173')).toBe('http://localhost:5173');
  });

  it('rejects *.vercel.app and falls back to production', () => {
    expect(resolveOrigin('https://my-app.vercel.app')).toBe('https://primkron.ro');
  });

  it('rejects unknown origin and falls back to production', () => {
    expect(resolveOrigin('https://evil.com')).toBe('https://primkron.ro');
  });

  it('falls back to production for empty string origin', () => {
    expect(resolveOrigin('')).toBe('https://primkron.ro');
  });

  it('falls back to production for null origin', () => {
    expect(resolveOrigin(null)).toBe('https://primkron.ro');
  });

  it('falls back to production for undefined origin', () => {
    expect(resolveOrigin(undefined)).toBe('https://primkron.ro');
  });
});

// ---------------------------------------------------------------------------
// 2. Tenant Isolation (fail-closed)
// ---------------------------------------------------------------------------
function assertTenantAccess(
  requestDealershipId: string | null | undefined,
  resourceDealershipId: string
): boolean {
  if (!requestDealershipId) return false; // fail-closed
  return requestDealershipId === resourceDealershipId;
}

describe('Tenant isolation', () => {
  it('rejects null dealershipId (fail-closed)', () => {
    expect(assertTenantAccess(null, 'dealership-abc')).toBe(false);
  });

  it('rejects undefined dealershipId (fail-closed)', () => {
    expect(assertTenantAccess(undefined, 'dealership-abc')).toBe(false);
  });

  it('rejects empty string dealershipId (fail-closed)', () => {
    expect(assertTenantAccess('', 'dealership-abc')).toBe(false);
  });

  it('rejects mismatched dealershipId', () => {
    expect(assertTenantAccess('dealership-xyz', 'dealership-abc')).toBe(false);
  });

  it('allows matching dealershipId', () => {
    expect(assertTenantAccess('dealership-abc', 'dealership-abc')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 3. HMAC State Signing / Verification (Web Crypto API)
// ---------------------------------------------------------------------------
// Mirrors anaf-oauth-init generateSignedState + anaf-oauth-callback verifyOAuthState

function toHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function generateSignedState(
  dealershipId: string,
  userId: string,
  secret: string,
  timestamp?: number
): Promise<string> {
  const ts = String(timestamp ?? Date.now());
  const payload = `${dealershipId}:${userId}:${ts}`;

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return `${payload}:${toHex(sig)}`;
}

async function verifyOAuthState(
  state: string,
  secret: string,
  now?: number
): Promise<{ dealershipId: string; userId: string } | null> {
  const parts = state.split(':');
  if (parts.length < 4) return null;

  const signature = parts.pop()!;
  const timestamp = parts.pop()!;
  const userId = parts.pop()!;
  const dealershipId = parts.join(':');

  if (!dealershipId || !userId || !timestamp || !signature) return null;

  const currentTime = now ?? Date.now();
  const stateAge = currentTime - Number(timestamp);
  if (Number.isNaN(stateAge) || stateAge > 10 * 60 * 1000 || stateAge < 0) return null;

  const payload = `${dealershipId}:${userId}:${timestamp}`;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  const expectedSig = toHex(sig);

  if (signature !== expectedSig) return null;
  return { dealershipId, userId };
}

describe('HMAC state signing', () => {
  const SECRET = 'test-secret-key-for-hmac-signing';
  const DEALERSHIP = 'dealership-uuid-123';
  const USER = 'user-uuid-456';

  it('produces state in format "dealership_id:user_id:timestamp:signature"', async () => {
    const state = await generateSignedState(DEALERSHIP, USER, SECRET, 1700000000000);
    const parts = state.split(':');
    expect(parts.length).toBe(4);
    expect(parts[0]).toBe(DEALERSHIP);
    expect(parts[1]).toBe(USER);
    expect(parts[2]).toBe('1700000000000');
    expect(parts[3]).toMatch(/^[0-9a-f]{64}$/); // SHA-256 = 32 bytes = 64 hex chars
  });

  it('valid state within 10 min is accepted', async () => {
    const now = Date.now();
    const state = await generateSignedState(DEALERSHIP, USER, SECRET, now);
    const result = await verifyOAuthState(state, SECRET, now + 5 * 60 * 1000); // 5 min later
    expect(result).toEqual({ dealershipId: DEALERSHIP, userId: USER });
  });

  it('expired state (>10 min) is rejected', async () => {
    const now = Date.now();
    const state = await generateSignedState(DEALERSHIP, USER, SECRET, now);
    const result = await verifyOAuthState(state, SECRET, now + 11 * 60 * 1000); // 11 min later
    expect(result).toBeNull();
  });

  it('tampered signature is rejected', async () => {
    const state = await generateSignedState(DEALERSHIP, USER, SECRET, Date.now());
    const tampered = state.slice(0, -4) + 'dead';
    const result = await verifyOAuthState(tampered, SECRET, Date.now());
    expect(result).toBeNull();
  });

  it('wrong secret is rejected', async () => {
    const now = Date.now();
    const state = await generateSignedState(DEALERSHIP, USER, SECRET, now);
    const result = await verifyOAuthState(state, 'wrong-secret', now);
    expect(result).toBeNull();
  });

  it('future timestamp (negative age) is rejected', async () => {
    const now = Date.now();
    const state = await generateSignedState(DEALERSHIP, USER, SECRET, now + 60_000);
    const result = await verifyOAuthState(state, SECRET, now);
    expect(result).toBeNull();
  });

  it('malformed state with too few parts is rejected', async () => {
    const result = await verifyOAuthState('only:two', SECRET);
    expect(result).toBeNull();
  });
});
