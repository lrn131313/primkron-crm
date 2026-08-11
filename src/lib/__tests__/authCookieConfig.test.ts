import { describe, expect, it } from 'vitest';
import { ADMIN_AUTH_COOKIE, configCookieAuth } from '@/lib/authCookieConfig';

/**
 * Admin are sesiunea LUI; site-ul şi CRM-ul rămân legate între ele.
 *
 * Cerinţa owner-ului (11 aug 2026): un cont logat în admin, ALT cont logat în
 * CRM, în acelaşi browser. Şi să nu se strice SSO-ul site ↔ CRM din iulie.
 *
 * Cele două proprietăţi care fac separarea sunt NUMELE fursecului (admin nu
 * citeşte sesiunea comună) şi DOMENIUL (sesiunea admin nu se scurge spre
 * celelalte). Testele fixează amândouă, pe fiecare gazdă reală.
 */

const DOMENIU_PROD = '.primkron.ro';

describe('pe suprafeţele legate prin SSO', () => {
  it('CRM-ul foloseşte fursecul comun, pe tot domeniul', () => {
    expect(configCookieAuth('app.primkron.ro', DOMENIU_PROD)).toEqual({
      name: undefined,
      domain: DOMENIU_PROD,
    });
  });

  it('local, fără domeniu setat, rămâne fursec pe gazdă — ca înainte', () => {
    expect(configCookieAuth('localhost', undefined)).toEqual({
      name: undefined,
      domain: undefined,
    });
    // `''` (variabilă goală) nu e un domeniu — ar produce un fursec invalid.
    expect(configCookieAuth('localhost', '').domain).toBeUndefined();
  });
});

describe('pe admin', () => {
  it('🟥 alt NUME: admin nu vede sesiunea comună, chiar dacă browserul i-o trimite', () => {
    const config = configCookieAuth('admin.primkron.ro', DOMENIU_PROD);
    expect(config.name).toBe(ADMIN_AUTH_COOKIE);
    expect(config.name).not.toBeUndefined();
  });

  it('🟥 fără DOMENIU: sesiunea admin nu se scurge spre site sau CRM', () => {
    // Un fursec fără domeniu explicit e valabil doar pe gazda care l-a scris.
    // Cu `.primkron.ro` aici, cheia biroului ar deschide iar tot blocul.
    expect(configCookieAuth('admin.primkron.ro', DOMENIU_PROD).domain).toBeUndefined();
  });

  it('şi în dev, admin.localhost e separat de localhost', () => {
    expect(configCookieAuth('admin.localhost', undefined)).toEqual({
      name: ADMIN_AUTH_COOKIE,
      domain: undefined,
    });
  });
});
