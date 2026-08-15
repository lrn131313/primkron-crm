import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ETRANSPORT_ACTIV, SPV_IN_PRODUCTIE, TRADE_IN_ACTIV } from '@/lib/features/launchScope';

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
  it('ambele integrări ANAF sunt stinse pentru CLIENŢI până le testăm pe bune', () => {
    // Dacă pică, cineva reaprinde înainte de lansare. Nu „repara" testul:
    // întreabă dacă integrarea a fost exersată contra SPV-ului real.
    expect(ETRANSPORT_ACTIV).toBe(false);

    /* Se verifică `SPV_IN_PRODUCTIE`, nu `CONEXIUNE_SPV_ACTIVA`. Al doilea e
       adevărat şi pe `npm run dev`, intenţionat: altfel nu ne-am putea uita la
       ecran fără să aprindem comutatorul de mână şi să riscăm să uităm să-l
       stingem. Ce ajunge la client trece prin `vite build`, unde
       `import.meta.env.DEV` devine `false` la compilare. */
    expect(SPV_IN_PRODUCTIE).toBe(false);
  });

  it('trade-in-ul e stins până se termină modulul', () => {
    // Dacă pică, cineva l-a reaprins. Nu „repara" testul: întreabă dacă
    // modulul chiar a fost terminat — azi nu există niciun ecran care să SCRIE
    // `sales.trade_in_value`, deci reaprinderea ar arăta rubrici care nu se
    // completează niciodată.
    expect(TRADE_IN_ACTIV).toBe(false);
  });
});

describe('trade-in ascuns', () => {
  const CONSUMATORI = [
    'src/features/car-form/components/pricing/PricingTab.tsx',
    'src/features/customer-form/components/contact/VehicleInterestSection.tsx',
    'src/components/customers/DealContextBlock.tsx',
    'src/components/sales/detail/SaleInfoTab.tsx',
    'src/components/sales/SaleFormBasicsTab.tsx',
  ] as const;

  it('fiecare loc care arată trade-in trece prin comutator', () => {
    for (const cale of CONSUMATORI) {
      expect(sursa(cale), cale).toMatch(/TRADE_IN_ACTIV/);
    }
  });

  it('opțiunea „Trade-in" nu se mai poate ALEGE dintr-o vânzare nouă', () => {
    // Cea mai importantă dintre toate: celelalte patru ecrane doar AFIȘEAZĂ
    // trade-in. Ăsta e singurul prin care se pot crea date noi. Ascunse doar
    // afișările, poarta de intrare rămâne deschisă — agentul alege „Trade-in"
    // din lista „Tip vânzare" și scrie în bază exact ca înainte.
    const formular = sursa('src/components/sales/SaleFormBasicsTab.tsx');
    expect(formular).toMatch(/SALE_TYPES[\s\S]{0,120}TRADE_IN_ACTIV[\s\S]{0,80}trade_in/);
  });

  it('`trade_in` RĂMÂNE în SALE_TYPES — se filtrează la randare, nu se scoate', () => {
    // Scos din listă, `getSaleTypeLabel` n-ar mai avea ce traduce și ar tipări
    // slug-ul brut `trade_in` pe vânzările vechi, iar `Select`-ul ar arăta
    // placeholderul „Selectează tipul" pe ele — și le-ar rescrie tipul tăcut
    // la prima salvare.
    const schema = sursa('src/features/sale-form/schema.ts');
    expect(schema).toMatch(/value: 'trade_in'/);
  });

  it('tipul vânzării se tipărește pe românește, nu ca slug', () => {
    // Fila „Info" scria valoarea brută din coloană: pe o vânzare de trade-in
    // dealerul citea `trade_in`, netradus, pe un ecran în română.
    const fila = sursa('src/components/sales/detail/SaleInfoTab.tsx');
    expect(fila).toMatch(/getSaleTypeLabel\(sale\.sale_type\)/);
    expect(fila).not.toMatch(/sale\.sale_type \|\| 'retail'/);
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
    //
    // ⚠️ Asertiunea a fost RAFINATĂ pe 6 aug 2026, nu slăbită. Înainte cerea ca
    // fișierul să nu pomenească DELOC comutatorul — un test ieftin, corect cât
    // timp pagina n-avea niciun motiv legitim să-l atingă. Acum are unul:
    // butonul de trimitere DIRECTĂ la ANAF trebuie stins, fiindcă fără conexiune
    // n-are cum să funcționeze, iar un buton care promite și nu poate e mai rău
    // decât lipsa lui. Regula păzită e aceeași; se verifică pe bucăți, nu în
    // bloc.
    const detaliu = sursa('src/pages/invoices/InvoiceDetailPage.tsx');
    expect(detaliu).toMatch(/xml_generated/);

    // Cele două acțiuni de XML există necondiționat, în lista de acțiuni.
    expect(detaliu).toMatch(/label: 'Generare XML'/);
    expect(detaliu).toMatch(/label: 'Descarcă XML salvat'/);

    // Iar comutatorul păzește EXACT trimiterea directă, nu altceva.
    expect(detaliu).toMatch(/CONEXIUNE_SPV_ACTIVA && \([\s\S]{0,600}Trimite acum la ANAF/);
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

describe('punctele de lucru au plecat de tot', () => {
  /* Nu mai e un comutator, e o absenţă.
   *
   * Owner, 14 aug 2026: „nu avem puncte de lucru la momentul actual […]
   * renunţă complet la codul care face asta." Aşa că a plecat tot: selectorul,
   * secţiunea din Setări, cârligele, coloanele `branch_id` de pe nouă mese şi
   * masa `branches` — măsurat înainte, niciun rând din 461 nu avea vreo
   * valoare acolo.
   *
   * Proba de mai jos NU e o listă scrisă de mână. Umblă prin tot `src/` şi
   * cere să nu găsească nimic. Dacă mâine cineva reface funcţia pe jumătate —
   * o coloană aici, un cârlig dincolo — testul o vede. */
  const fisiereleDin = (folder: string): string[] => {
    const iesire: string[] = [];
    for (const intrare of readdirSync(folder, { withFileTypes: true })) {
      const cale = join(folder, intrare.name);
      if (intrare.isDirectory()) iesire.push(...fisiereleDin(cale));
      else if (/\.(ts|tsx)$/.test(intrare.name)) iesire.push(cale);
    }
    return iesire;
  };

  it('niciun fişier din src nu mai ştie de puncte de lucru', () => {
    /* `types.ts` se generează din bază — dacă apare acolo, coloana s-a întors
       în bază, ceea ce testul TREBUIE să prindă, deci nu se sare peste el. */
    const vinovate = fisiereleDin(join(process.cwd(), 'src'))
      // Fişierul ăsta ţine chiar tiparul căutat; altfel s-ar reclama pe sine.
      .filter((f) => !f.endsWith('launchScope.test.ts'))
      .filter((f) =>
        /branch_id|default_branch_id|useBranches|BranchSelector|useCurrentBranch|PUNCTE_DE_LUCRU/.test(
          readFileSync(f, 'utf8')
        )
      )
      .map((f) => f.replace(process.cwd() + '/', ''));

    expect(vinovate, `puncte de lucru rămase în: ${vinovate.join(', ')}`).toEqual([]);
  });
});
