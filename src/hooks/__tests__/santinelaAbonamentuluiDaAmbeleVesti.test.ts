import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Când se schimbă rândul de abonament, ecranul află DOUĂ lucruri, nu unul.
 *
 * ## Ce se vedea
 *
 * Dealerul plătește pe primkron.ro. Rândul lui de abonament se schimbă în
 * bază: primește `stripe_customer_id`, iar `motiv` trece de pe „acordat" pe
 * „plata". Santinela de timp real vede schimbarea și împrospătează starea
 * abonamentului — dar NU și ce știe Stripe despre firmă.
 *
 * `useBillingOverview` ține răspunsul vechi încă un minut (`staleTime`
 * 60.000 ms). Adică omul tocmai a plătit, se întoarce în aplicație, și citește
 * încă „Abonamentul a fost activat de echipa Primkron, fără plată cu cardul",
 * fără butonul spre portal și fără facturi.
 *
 * Comparație: ai un singur clopoțel la ușă, dar două camere în care trebuie să
 * se audă. Îl legaseși doar la una.
 *
 * ## Ce ține proba
 *
 * Că amândouă întrebările se șterg din cache de aceeași santinelă, și că
 * cheile lor vin dintr-un singur loc — nu scrise de mână în două fișiere care
 * se pot despărți în tăcere.
 */

const SURSA_SANTINELA = readFileSync(
  join(process.cwd(), 'src/hooks/useSubscriptionStatus.ts'),
  'utf8'
);
const SURSA_CARLIG = readFileSync(join(process.cwd(), 'src/hooks/useBillingOverview.ts'), 'utf8');

/** Doar codul: comentariile POVESTESC exact bug-ul, iar paza n-are voie să se
 *  sperie de descrierea hoțului. */
function doarCodul(sursa: string): string {
  return sursa
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((l) => l.replace(/\/\/.*$/, ''))
    .join('\n');
}

describe('cheile stau într-un singur loc', () => {
  it('fabrica de chei le știe pe toate trei', () => {
    expect(queryKeys.subscriptionStatus('firma-1')).toEqual(['subscription-status', 'firma-1']);
    expect(queryKeys.billingOverview('firma-1')).toEqual(['billing-overview', 'firma-1']);
    expect(queryKeys.facturileMeleDeAbonament('firma-1')).toEqual([
      'facturile-mele-de-abonament',
      'firma-1',
    ]);
  });

  it('🟥 cheia facturilor poartă FIRMA — altfel actele unei firme rămân peste alta', () => {
    expect(queryKeys.facturileMeleDeAbonament('firma-1')).not.toEqual(
      queryKeys.facturileMeleDeAbonament('firma-2')
    );
  });

  it('🟥 cârligul nu-și mai scrie cheia de mână', () => {
    const cod = doarCodul(SURSA_CARLIG);
    expect(cod).toContain('queryKeys.billingOverview(');
    // Şirul scris direct ar fi a doua copie a aceleiaşi chei.
    expect(cod).not.toMatch(/queryKey:\s*\[\s*'billing-overview'/);
  });
});

describe('santinela de timp real', () => {
  const cod = doarCodul(SURSA_SANTINELA);

  it('ascultă chiar masa abonamentelor (altfel proba de mai jos e pe gol)', () => {
    expect(cod).toContain("table: 'subscriptions'");
    expect(cod).toContain('postgres_changes');
  });

  it('🟥 șterge din cache TOATE cele trei întrebări, nu doar starea abonamentului', () => {
    expect(cod).toContain('queryKeys.subscriptionStatus(dealershipId)');
    expect(cod).toContain('queryKeys.billingOverview(dealershipId)');
    /* Plata reînnoirii naște și factura lunii. Fără vestea asta, omul care
       tocmai a plătit citește încă un tabel gol — exact hârtia pentru care a
       venit. */
    expect(cod).toContain('queryKeys.facturileMeleDeAbonament(dealershipId)');
  });
});
