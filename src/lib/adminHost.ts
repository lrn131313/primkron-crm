/**
 * Admin subdomain detection + cross-domain navigation helpers.
 *
 * Primkron splits the platform across two domains for cookie isolation:
 *   - app.primkron.ro     → dealer CRM (owners + agents)
 *   - admin.primkron.ro   → Primkron staff admin (saas_admin only)
 *
 * Local dev: any hostname matching `admin.localhost` is treated as admin,
 * everything else as dealer. Visit http://admin.localhost:8080 to exercise
 * the admin flow locally.
 */

const ADMIN_HOSTS = new Set([
  'admin.primkron.ro',
  // Local dev — modern browsers resolve any *.localhost → 127.0.0.1
  'admin.localhost',
]);

const APP_HOSTS = new Set(['app.primkron.ro', 'localhost', '127.0.0.1']);

export function isAdminSubdomain(hostname: string = window.location.hostname): boolean {
  return ADMIN_HOSTS.has(hostname);
}

export function isAppSubdomain(hostname: string = window.location.hostname): boolean {
  return APP_HOSTS.has(hostname);
}

/**
 * Build the canonical admin URL that mirrors the dealer URL on the other domain.
 * Used when a saas_admin tries to access /administrare/* from the dealer
 * domain — we send them to the admin domain instead.
 */
export function adminUrl(pathname: string = '/administrare'): string {
  if (import.meta.env.DEV) {
    // Same port, swap host (admin.localhost:8080 → /administrare)
    const port = window.location.port ? `:${window.location.port}` : '';
    return `http://admin.localhost${port}${pathname}`;
  }
  return `https://admin.primkron.ro${pathname}`;
}

/**
 * Build the canonical dealer (CRM) URL. Used when a non-saas_admin user
 * lands on admin.primkron.ro — we redirect them to the dealer app.
 */
export function appUrl(pathname: string = '/'): string {
  if (import.meta.env.DEV) {
    const port = window.location.port ? `:${window.location.port}` : '';
    return `http://localhost${port}${pathname}`;
  }
  return `https://app.primkron.ro${pathname}`;
}
