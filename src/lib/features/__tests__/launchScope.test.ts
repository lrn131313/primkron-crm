import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONEXIUNE_SPV_ACTIVA, ETRANSPORT_ACTIV } from '@/lib/features/launchScope';

/**
 * Un comutator de lansare se strică într-un singur fel: cineva îl stinge într-un
 * loc și uită altul. Rezultatul e o intrare care duce la un ecran inexistent, sau
 * un text care promite ceva ce nu se poate face. Testele de aici enumeră locurile
 * care trebuie să se miște împreună cu comutatorul — ca reaprinderea de după
 * lansare să fie o listă, nu o vânătoare.
 */

const sursa = (cale: string) =>
  readFileSync(join(process.cwd(), cale), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('domeniul de lansare', () => {
  it('ambele integrări ANAF sunt stinse până le testăm pe bune', () => {
    // Dacă pică, cineva reaprinde înainte de lansare. Nu „repara" testul:
    // întreabă dacă integrarea a fost exersată contra SPV-ului real.
    expect(ETRANSPORT_ACTIV).toBe(false);
    expect(CONEXIUNE_SPV_ACTIVA).toBe(false);
  });
});

describe('e-Transport ascuns', () => {
  const CONSUMATORI = [
    'src/pages/sales/SaleDetailPage.tsx',
    'src/pages/sales/useSaleDetailPageHeader.tsx',
    'src/pages/settings/sections/IntegrationsSection.tsx',
  ] as const;

  it('fiecare loc care arată e-Transport trece prin comutator', () => {
    for (const cale of CONSUMATORI) {
      expect(sursa(cale), cale).toMatch(/ETRANSPORT_ACTIV/);
    }
  });

  it('nici fila, nici lista de file valide nu apar necondiționat', () => {
    // Cele două trebuie să dispară împreună: dacă rămâne doar intrarea din
    // meniu, utilizatorul dă de un tab gol; dacă rămâne doar `VALID_TABS`,
    // un semn de carte cu `?tab=etransport` deschide un ecran fără conținut.
    const pagina = sursa('src/pages/sales/SaleDetailPage.tsx');
    const meniu = sursa('src/pages/sales/useSaleDetailPageHeader.tsx');

    expect(pagina).toMatch(/ETRANSPORT_ACTIV \? \['etransport'\]/);
    expect(pagina).toMatch(/\.\.\.\(ETRANSPORT_ACTIV[\s\S]{0,80}id: 'etransport'/);
    expect(meniu).toMatch(/\.\.\.\(ETRANSPORT_ACTIV[\s\S]{0,120}id: 'etransport'/);
  });

  it('setările nu trimit utilizatorul într-o filă care nu există', () => {
    // Vezi mai jos aceeași grijă pentru e-Factura: un card care indică un
    // ecran ascuns e mai rău decât un card care lipsește.
    // Regresia pe care o păzim: cardul din Setări spunea „se completează din
    // fila «e-Transport» a vânzării respective". Cu fila ascunsă, propoziția
    // devine o indicație către nicăieri. Are voie să existe, dar numai în
    // ramura aprinsă.
    const setari = sursa('src/pages/settings/sections/IntegrationsSection.tsx');
    const trimitereLaFila = /fila „e-Transport"/;

    expect(setari).toMatch(trimitereLaFila);

    const [inainteDeComutator] = setari.split('ETRANSPORT_ACTIV ?');
    expect(inainteDeComutator).not.toMatch(trimitereLaFila);
  });
});

describe('conexiunea SPV ascunsă, XML-ul păstrat', () => {
  it('ecranul de conectare la SPV trece prin comutator', () => {
    const setari = sursa('src/pages/settings/sections/IntegrationsSection.tsx');
    expect(setari).toMatch(/CONEXIUNE_SPV_ACTIVA \?[\s\S]{0,60}<EfacturaSettingsTab \/>/);
  });

  it('fila „Primite" dispare odată cu rândul de file', () => {
    // Nu doar fila: cu una singură rămasă, un rând de file arată a ecran
    // neterminat. Ambele trebuie să atârne de același comutator.
    const facturi = sursa('src/pages/invoices/InvoicesPage.tsx');
    expect(facturi).toMatch(/CONEXIUNE_SPV_ACTIVA && \(\s*<TabsList>/);
    expect(facturi).toMatch(/CONEXIUNE_SPV_ACTIVA && \(\s*<TabsContent value="primite"/);
  });

  it('generarea și descărcarea XML-ului NU sunt atinse de comutator', () => {
    // Partea asta rămâne aprinsă intenționat: e singura verificată contra
    // validatorului public ANAF și singura cale de conformare a dealerului.
    // Dacă cineva o stinge „ca să fie curat", pică aici.
    const detaliu = sursa('src/pages/invoices/InvoiceDetailPage.tsx');
    expect(detaliu).not.toMatch(/CONEXIUNE_SPV_ACTIVA/);
    expect(detaliu).toMatch(/xml_generated/);
  });

  it('niciun text rămas nu cere conectarea la SPV ca să poți factura', () => {
    // Regresia păzită: „conectează-te la ANAF SPV din pagina de setări",
    // afișat pe un ecran de unde conectarea nu mai e posibilă.
    for (const cale of [
      'src/pages/invoices/InvoicesPage.tsx',
      'src/pages/invoices/InvoiceDetailPage.tsx',
    ] as const) {
      const [inainteDeFilaPrimite] = sursa(cale).split('value="primite"');
      expect(inainteDeFilaPrimite, cale).not.toMatch(/conectează-te la ANAF SPV/i);
      expect(inainteDeFilaPrimite, cale).not.toMatch(/conexiunea la ANAF SPV/i);
    }
  });
});
