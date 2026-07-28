import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Emiterea unei facturi nu are nimic de-a face cu conexiunea la SPV.
 *
 * XML-ul se construiește local — `generateInvoiceXml.ts` nu atinge niciun token
 * — și se încarcă manual în portalul ANAF. Modulul stătea totuși în întregime
 * după `isConnected`: buton dezactivat, KPI-uri ascunse, iar lista facturilor
 * DEJA emise înlocuită cu „e-Factura nu este conectat". Cu 7 din 8 dealeri
 * fără token, facturarea era moartă la ei; celui cu token i-ar fi dispărut
 * lista la expirarea celor 90 de zile.
 *
 * Testul păzește exact recăderea: dacă cineva mai leagă o bucată din „Emise"
 * de starea conexiunii, pică aici.
 */

const SURSA = readFileSync(join(process.cwd(), 'src/pages/invoices/InvoicesPage.tsx'), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, '')
  .replace(/(^|[^:])\/\/.*$/gm, '$1');

/** Bucata de sursă dintre deschiderea filei „Emise" și cea a filei „Primite". */
function filaEmise(): string {
  const start = SURSA.indexOf('<TabsContent value="emise"');
  const end = SURSA.indexOf('<TabsContent value="primite"');
  expect(start, 'fila Emise nu mai există în sursă').toBeGreaterThan(-1);
  expect(end, 'fila Primite nu mai există în sursă').toBeGreaterThan(start);
  return SURSA.slice(start, end);
}

describe('facturile emise nu depind de conexiunea SPV', () => {
  it('fila „Emise" nu consultă starea conexiunii nicăieri', () => {
    expect(filaEmise()).not.toMatch(/isConnected/);
  });

  it('butonul „Factură nouă" nu se dezactivează după token', () => {
    const [antet] = SURSA.split('<TabsContent value="emise"');
    expect(antet).toMatch(/Factură nouă/);
    expect(antet).not.toMatch(/disabled=\{!isConnected\}/);
  });

  it('KPI-urile se afișează necondiționat', () => {
    expect(SURSA).toMatch(/<InvoicesKpiCards \/>/);
    expect(SURSA).not.toMatch(/isConnected && <InvoicesKpiCards/);
  });

  it('fila „Primite" păstrează poarta — sincronizarea chiar are nevoie de token', () => {
    // Contrapartea: nu vrem ca „reparația" să ajungă să ceară ANAF-ului
    // facturi primite fără să fim conectați.
    const primite = SURSA.slice(SURSA.indexOf('<TabsContent value="primite"'));
    expect(primite).toMatch(/!isConnected/);
    expect(primite).toMatch(/ReceivedInvoicesTab/);
  });

  it('generarea XML-ului chiar e independentă de token', () => {
    // Premisa întregii reparații. Dacă pică, poarta scoasă din „Emise" era
    // justificată și trebuie repusă.
    for (const cale of [
      'src/lib/efactura/generateInvoiceXml.ts',
      'src/lib/efactura/mapInvoiceToXmlData.ts',
    ]) {
      const sursa = readFileSync(join(process.cwd(), cale), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/(^|[^:])\/\/.*$/gm, '$1');
      expect(sursa, cale).not.toMatch(/spv_token|access_token|bearer/i);
    }
  });
});
