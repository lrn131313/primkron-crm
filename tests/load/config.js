// Shared configuration for k6 load tests
// Usage: import { BASE_URL, SUPABASE_URL, ... } from './config.js';

export const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
export const SUPABASE_URL = __ENV.SUPABASE_URL || 'https://rlimecnytanppzmgbtlp.supabase.co';
export const SUPABASE_KEY = __ENV.SUPABASE_KEY || '';
export const DEALERSHIP_ID = __ENV.DEALERSHIP_ID || '';
export const TEST_EMAIL = __ENV.TEST_EMAIL || '';
export const TEST_PASSWORD = __ENV.TEST_PASSWORD || '';

export const THRESHOLDS = {
  http_req_duration: ['p(95)<500', 'p(99)<2000'],
  http_req_failed: ['rate<0.01'],
};

/**
 * Build Supabase REST API headers using the anon key (or a user JWT).
 * Pass an access_token to use authenticated requests.
 */
export function supabaseHeaders(accessToken) {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${accessToken || SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    Prefer: 'return=representation',
  };
}

/**
 * Build Supabase REST URL for a given table with optional query params.
 */
export function restUrl(table, query) {
  const base = `${SUPABASE_URL}/rest/v1/${table}`;
  return query ? `${base}?${query}` : base;
}

/**
 * Build Supabase RPC URL.
 */
export function rpcUrl(fnName) {
  return `${SUPABASE_URL}/rest/v1/rpc/${fnName}`;
}
