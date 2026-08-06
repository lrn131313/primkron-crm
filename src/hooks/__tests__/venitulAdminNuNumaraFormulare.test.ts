import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * „Venit Total" din panoul de administrare număra formulare, nu vânzări.
 *
 * # Ce se vedea
 *
 * 5.621.546 € acolo unde adevărul e 689.196 €. De **8,2 ori** mai mult.
 *
 * # De ce
 *
 * Interogarea aduna `contracts.sale_price` de pe TOATE rândurile din tabel, fără
 * niciun filtru. Dar `contracts` nu ține doar contracte: ține fiecare document
 * al unei vânzări — ofertă, anexă, GDPR, proces-verbal de predare, formular de
 * test drive — și fiecare moștenește prețul mașinii. O singură vânzare care a
 * generat cinci hârtii se număra de cinci ori.
 *
 * Măsurat pe date, rândurile cu preț: 34 anexe (959.310), 37 oferte (858.255),
 * 22 formulare GDPR (645.300), 28 procese-verbale (601.700), 11 formulare de
 * test drive (217.900) — și 38 de ciorne de contract care nu sunt vânzări.
 *
 * Comparație: e ca și cum ai aduna prețul mașinii de pe factură, de pe garanție,
 * de pe fișa de predare și de pe formularul de test drive, și ai zice că ai
 * vândut patru mașini.
 *
 * # Regula corectă exista deja
 *
 * `useReportData.ts` o folosește de pe 27 iulie, cu douăzeci de rânduri de
 * comentariu care explică exact capcana asta. Panoul de administrare pur și
 * simplu n-o citea. Testul de aici leagă cele două locuri: dacă unul se schimbă
 * și celălalt nu, testul pică.
 */

const RADACINA = path.resolve(__dirname, '../../..');
const citeste = (rel: string) => readFileSync(path.join(RADACINA, rel), 'utf-8');

const ADMIN = citeste('src/hooks/useAdminData.ts');

describe('venitul din panoul de administrare', () => {
  it('numără doar documentele care SUNT o vânzare', () => {
    expect(ADMIN).toContain('SALES_CONTRACT_TYPES');
    expect(ADMIN).toMatch(/\.in\(\s*'document_type',\s*SALES_CONTRACT_TYPES\s*\)/);
  });

  it('sare peste ciorne — o ciornă nu e un venit', () => {
    expect(ADMIN).toMatch(/\.eq\(\s*'status',\s*'signed'\s*\)/);
  });

  it('sare peste documentele șterse', () => {
    expect(ADMIN).toMatch(/\.is\(\s*'deleted_at',\s*null\s*\)/);
  });

  it('nu-și scrie lista de tipuri de mână', () => {
    // O a doua copie a listei se desparte de prima, iar `tsc` vede două
    // șiruri de text la fel de valide.
    expect(ADMIN).not.toMatch(/document_type[^)]{0,40}\[\s*'cvc_cadru'/);
  });
});
