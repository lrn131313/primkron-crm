#!/usr/bin/env node
/**
 * Enroll + verify a TOTP MFA factor for a test account.
 *
 * The admin surface (admin.primkron.ro) is gated by RequireAdminMfa, which
 * requires the logged-in user to have ONE verified TOTP factor. Verified live
 * 2026-05-28: once a factor is enrolled, every admin login ALSO triggers an
 * AAL2 TOTP challenge ("Verificare în doi pași") — so automation must compute
 * a live code from the stored secret and submit it after the password step.
 *
 * This script enrolls + verifies the factor once. To drive the admin UI in
 * Playwright / DevTools, store the printed base32 secret as
 * TEST_PLATINUM_TOTP_SECRET (gitignored .env.local + GitHub secrets) and use
 * the same RFC 6238 totp() helper below to answer the login challenge.
 *
 * This is test infrastructure only — real (prod) saas_admins keep their own MFA.
 *
 * Usage:
 *   source .env.local && node scripts/enroll-test-mfa.mjs
 *
 * Env (read from process.env):
 *   VITE_SUPABASE_URL
 *   VITE_SUPABASE_PUBLISHABLE_KEY
 *   TEST_PLATINUM_EMAIL
 *   TEST_PLATINUM_PASSWORD
 *
 * Idempotent: if the account already has a verified TOTP factor it exits 0
 * without touching it. Stale unverified factors are cleaned first (mirrors
 * the in-app cleanup invariant: only status='unverified' is ever removed).
 */
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const URL = process.env.VITE_SUPABASE_URL;
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const EMAIL = process.env.TEST_PLATINUM_EMAIL;
const PASSWORD = process.env.TEST_PLATINUM_PASSWORD;
const FRIENDLY_NAME = process.env.MFA_FRIENDLY_NAME || 'Playwright E2E';

if (!URL || !KEY || !EMAIL || !PASSWORD) {
  console.error('Missing env. Run: source .env.local && node scripts/enroll-test-mfa.mjs');
  process.exit(1);
}

// ── RFC 4648 base32 decode ───────────────────────────────────────────────
function base32Decode(b32) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = b32.replace(/=+$/, '').toUpperCase().replace(/\s/g, '');
  let bits = '';
  for (const c of clean) {
    const val = alphabet.indexOf(c);
    if (val === -1) continue;
    bits += val.toString(2).padStart(5, '0');
  }
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    bytes.push(Number.parseInt(bits.slice(i, i + 8), 2));
  }
  return Buffer.from(bytes);
}

// ── RFC 6238 TOTP (SHA1, 6 digits, 30s) ──────────────────────────────────
function totp(secretB32, atMs = Date.now()) {
  const key = base32Decode(secretB32);
  let counter = Math.floor(atMs / 1000 / 30);
  const buf = Buffer.alloc(8);
  for (let i = 7; i >= 0; i--) {
    buf[i] = counter & 0xff;
    counter = Math.floor(counter / 256);
  }
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return (code % 1_000_000).toString().padStart(6, '0');
}

const sb = createClient(URL, KEY, { auth: { persistSession: false } });

async function main() {
  const { error: signInErr } = await sb.auth.signInWithPassword({
    email: EMAIL,
    password: PASSWORD,
  });
  if (signInErr) throw new Error(`signIn: ${signInErr.message}`);
  console.log(`✓ Signed in as ${EMAIL}`);

  const { data: list, error: listErr } = await sb.auth.mfa.listFactors();
  if (listErr) throw new Error(`listFactors: ${listErr.message}`);
  const all = list?.all ?? [];
  const verified = all.find((f) => f.factor_type === 'totp' && f.status === 'verified');
  if (verified) {
    console.log(`✓ Already has a verified TOTP factor (${verified.id}). Nothing to do.`);
    return;
  }
  // Clean stale unverified factors only (invariant: never delete verified).
  for (const f of all.filter((x) => x.status === 'unverified')) {
    await sb.auth.mfa.unenroll({ factorId: f.id });
    console.log(`  cleaned stale unverified factor ${f.id}`);
  }

  const { data: enroll, error: enrollErr } = await sb.auth.mfa.enroll({
    factorType: 'totp',
    friendlyName: FRIENDLY_NAME,
  });
  if (enrollErr) throw new Error(`enroll: ${enrollErr.message}`);
  const factorId = enroll.id;
  const secret = enroll.totp.secret;
  console.log(`✓ Enrolled factor ${factorId}`);

  const { data: chal, error: chalErr } = await sb.auth.mfa.challenge({ factorId });
  if (chalErr) throw new Error(`challenge: ${chalErr.message}`);

  // Compute a code; retry once across a time-step boundary if rejected.
  let verifyErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const code = totp(secret);
    const { error } = await sb.auth.mfa.verify({
      factorId,
      challengeId: chal.id,
      code,
    });
    if (!error) {
      verifyErr = null;
      break;
    }
    verifyErr = error;
    await new Promise((r) => setTimeout(r, 1500));
  }
  if (verifyErr) throw new Error(`verify: ${verifyErr.message}`);

  console.log('✓ Factor VERIFIED. Admin MFA gate will now pass on password login.');
  console.log('');
  console.log('── Store this secret (gitignored .env.local + GitHub secrets) ──');
  console.log(`TEST_PLATINUM_TOTP_SECRET=${secret}`);
}

main().catch((e) => {
  console.error('✗', e.message);
  process.exit(1);
});
