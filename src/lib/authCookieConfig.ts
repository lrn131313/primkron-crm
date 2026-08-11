import { isAdminSubdomain } from '@/lib/adminHost';

/**
 * Unde stă sesiunea de autentificare, în funcţie de uşa pe care ai intrat.
 *
 * # Ce se vedea
 *
 * Logat în CRM ca owner, deschideai admin.primkron.ro şi erai „logat" şi acolo,
 * cu acelaşi cont — şi invers. Owner-ul vrea două uşi cu două chei: un cont în
 * admin, ALT cont în CRM, în acelaşi browser, în acelaşi timp (11 aug 2026).
 *
 * # De ce se întâmpla
 *
 * SSO-ul dintre site (primkron.ro) şi CRM (app.primkron.ro), construit în
 * iulie, ţine sesiunea într-un fursec pus pe `.primkron.ro` — punctul din faţă
 * înseamnă „valabil pe TOATE subdomeniile". Admin e un subdomeniu, deci primea
 * şi el aceeaşi cheie, deşi nimeni nu i-o dăduse anume.
 *
 * Comparaţie: cheia de la scară deschide toate apartamentele din bloc. Bună
 * între site şi CRM, care sunt dinadins acelaşi „apartament" — dar admin e
 * biroul firmei, nu un apartament.
 *
 * # Cum se separă
 *
 * Fursecul are două proprietăţi care contează:
 *   - NUMELE: clientul de autentificare citeşte doar fursecul cu numele lui.
 *     Admin primeşte alt nume, deci nu vede sesiunea CRM nici măcar când
 *     browserul i-o trimite (fursecele de pe `.primkron.ro` ajung la toate
 *     subdomeniile — asta nu putem opri, dar putem să n-o citim).
 *   - DOMENIUL: fără domeniu explicit, fursecul e valabil DOAR pe gazda care
 *     l-a scris. Sesiunea admin nu se scurge înapoi spre site sau CRM.
 *
 * Site ↔ CRM rămân legate exact ca înainte — ramura lor nu se atinge.
 *
 * # Cine păzeşte CONTUL (nu doar sesiunea)
 *
 * Separarea de aici e despre sesiuni. Regula „în admin intră doar saas_admin"
 * era deja pusă, în două straturi: `Index.tsx` dă afară orice alt rol (cu
 * signOut + redirect spre CRM), iar rutele stau sub
 * `ProtectedRoute allowedRoles={['saas_admin']}`.
 *
 * Funcţie pură, ca să se poată proba fără browser.
 */

/** Numele fursecului de sesiune al suprafeţei de admin. */
export const ADMIN_AUTH_COOKIE = 'pk-admin-auth';

export interface ConfigCookieAuth {
  /** `undefined` = numele implicit supabase (`sb-<ref>-auth-token`). */
  name: string | undefined;
  /** `undefined` = fursec valabil doar pe gazda curentă. */
  domain: string | undefined;
}

export function configCookieAuth(
  hostname: string,
  cookieDomainDinEnv: string | undefined
): ConfigCookieAuth {
  if (isAdminSubdomain(hostname)) {
    return { name: ADMIN_AUTH_COOKIE, domain: undefined };
  }
  return { name: undefined, domain: cookieDomainDinEnv || undefined };
}
