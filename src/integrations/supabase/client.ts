import { createBrowserClient } from '@supabase/ssr';
import { configCookieAuth } from '@/lib/authCookieConfig';
import type { Database } from './types';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Import the supabase client like this:
// import { supabase } from "@/integrations/supabase/client";

/**
 * Shared-session SSO (2026-07-18): the auth session lives in COOKIES so the
 * marketing site (primkron.ro, @supabase/ssr server client) and the CRM
 * (app.primkron.ro) read the SAME Supabase session — login/logout on either
 * side applies to both. In production VITE_AUTH_COOKIE_DOMAIN=.primkron.ro
 * scopes the cookies to the apex domain; locally it is unset → host-only
 * localhost cookies, which dev servers on different ports still share
 * (cookies ignore ports).
 *
 * 🟥 Excepţia (11 aug 2026): admin.primkron.ro NU mai face parte din sesiunea
 * comună — fursec propriu, alt nume, valabil doar pe gazda lui. Un cont în
 * admin, alt cont în CRM, simultan. Regula şi proba: `lib/authCookieConfig`.
 */
const cookie = configCookieAuth(window.location.hostname, import.meta.env.VITE_AUTH_COOKIE_DOMAIN);

export const supabase = createBrowserClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  cookieOptions: {
    name: cookie.name,
    domain: cookie.domain,
    path: '/',
    sameSite: 'lax',
    // Secure independent of the domain env var — a prod build without
    // VITE_AUTH_COOKIE_DOMAIN must still mark cookies Secure on HTTPS.
    secure: import.meta.env.PROD,
    // ~400 days (Chrome's cap); refresh-token rotation keeps it alive.
    maxAge: 60 * 60 * 24 * 400,
  },
});

/**
 * One-time migration of the pre-SSO localStorage session → cookies, so users
 * logged in before the storage switch are not logged out by it. supabase-js v2
 * stored the session under `sb-<project-ref>-auth-token`; setSession() writes
 * the cookie jar. The legacy key is removed either way — a dead/rotated token
 * is unusable anyway.
 *
 * AuthProvider AWAITS `authReady` before subscribing to onAuthStateChange:
 * setSession here fires SIGNED_IN at module-load time, BEFORE React mounts —
 * a subscriber attached later would miss it and stay on the login screen
 * (observed empirically). Subscribing after the migration instead relies on
 * supabase-js's per-subscriber INITIAL_SESSION replay, which is race-free.
 */
// Key derivation assumes the default `<project-ref>.supabase.co` URL shape —
// a custom auth domain would extract the wrong ref (acceptable: this project
// uses the default domain; the key then simply never matches and the
// migration no-ops).
const LEGACY_STORAGE_KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
export const authReady: Promise<void> = (async () => {
  try {
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!legacy) return;
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      const parsed = JSON.parse(legacy) as { access_token?: string; refresh_token?: string };
      if (parsed?.access_token && parsed?.refresh_token) {
        await supabase.auth.setSession({
          access_token: parsed.access_token,
          refresh_token: parsed.refresh_token,
        });
      }
    }
  } catch (err) {
    // Migration is best-effort: on failure the user simply re-logs in once.
    console.error('Migrarea sesiunii pre-SSO a eșuat:', err);
  } finally {
    // Remove in every case — a corrupt/dead legacy value would otherwise be
    // re-parsed (and re-fail) on every boot.
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // storage unavailable — nothing to clean
    }
  }
})();
