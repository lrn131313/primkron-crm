import { createHmac } from 'node:crypto';
import type { Page } from '@playwright/test';

export const BASE = 'http://localhost:8080';

/**
 * Admin surface origin. Since the admin-subdomain migration (2026-05-27) the
 * SaaS admin panel is host-routed: `localhost` renders DealerRoutes and
 * `/administrare/*` there hard-redirects (window.location.replace) to
 * `admin.localhost` — a DIFFERENT origin with its own localStorage, so a
 * dealer-surface login can never carry over. Admin tests must authenticate
 * directly on this origin. See src/lib/adminHost.ts + src/routes/DealerRoutes.tsx.
 */
export const ADMIN_BASE = 'http://admin.localhost:8080';

/** RFC 4648 base32 → bytes (Supabase TOTP secrets are base32, no padding). */
function base32Decode(input: string): Buffer {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of input.replace(/=+$/, '').toUpperCase()) {
    const idx = alphabet.indexOf(char);
    if (idx === -1) throw new Error(`Invalid base32 character in TOTP secret: ${char}`);
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** RFC 6238 TOTP (SHA-1, 30s step, 6 digits) — what Supabase GoTrue verifies. */
export function totpCode(base32Secret: string, timestampMs: number = Date.now()): string {
  const counter = Math.floor(timestampMs / 1000 / 30);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));
  const digest = createHmac('sha1', base32Decode(base32Secret)).update(counterBuf).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const code = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return code.toString().padStart(6, '0');
}

// One code per 30s window: GoTrue rejects replays, and consecutive tests can
// log in within the same window. Module scope is safe — the suite runs the
// MFA flows on a single worker process.
let lastUsedTotpWindow = 0;

/**
 * Complete the "Verificare în doi pași" screen (MfaVerifyScreen) that follows
 * a password sign-in for accounts with a verified TOTP factor.
 * Waits out window boundaries and never reuses a code.
 */
export async function completeMfaChallenge(page: Page, base32Secret: string) {
  const codeInput = page.getByLabel('Cod de verificare');
  await codeInput.waitFor({ timeout: 15_000 });
  const currentWindow = () => Math.floor(Date.now() / 30_000);
  // Don't submit a code already used this run, nor within the last 3s of a
  // window (the server-side verify could land in the next window and reject).
  while (currentWindow() === lastUsedTotpWindow || Date.now() % 30_000 > 27_000) {
    await page.waitForTimeout(500);
  }
  lastUsedTotpWindow = currentWindow();
  await codeInput.fill(totpCode(base32Secret));
  await page.getByRole('button', { name: 'Verifică' }).click();
}

/**
 * Full admin login on the admin origin: password sign-in on AdminAuthPage,
 * then the mandatory TOTP challenge (RequireAdminMfa has no skip), then the
 * saas_admin redirect to /administrare.
 */
export async function loginAsAdmin(
  page: Page,
  email: string,
  password: string,
  totpSecret: string
) {
  await page.goto(ADMIN_BASE);
  const emailInput = page.getByRole('textbox', { name: 'Email' });
  await emailInput.waitFor({ timeout: 10_000 });
  await emailInput.fill(email);
  await page.getByRole('textbox', { name: 'Parolă' }).fill(password);
  await page.getByRole('button', { name: 'Intră în cont' }).click();
  await completeMfaChallenge(page, totpSecret);
  await page.waitForURL(/\/administrare/, { timeout: 20_000 });
}

/** Collect JS console errors during a test */
export function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  return errors;
}

/** Filter out known noise (WebSocket, Supabase realtime, React DevTools) */
export function fatalErrors(errors: string[]) {
  return errors.filter(
    (e) =>
      !e.includes('WebSocket') &&
      !e.includes('supabase') &&
      !e.includes('React Router Future') &&
      !e.includes('Download the React DevTools')
  );
}

/** Fill a form field by its label */
export async function fillField(page: Page, label: string, value: string) {
  const field = page.getByLabel(label, { exact: false });
  await field.fill(value);
}

/** Expect a toast notification with given text */
export async function expectToast(page: Page, text: string) {
  await page.getByText(text).waitFor({ state: 'visible', timeout: 5000 });
}

/** Assert zero fatal JS errors accumulated */
export function assertNoFatalErrors(errors: string[]) {
  const fatal = fatalErrors(errors);
  if (fatal.length > 0) {
    throw new Error(`JS errors found:\n${fatal.join('\n')}`);
  }
}
