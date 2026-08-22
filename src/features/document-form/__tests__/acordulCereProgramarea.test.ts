import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { emptyValues, formValuesToInsert } from '@/features/document-form/mappers';
import type { DocumentFormData } from '@/features/document-form/schema';

/**
 * 🟥 Ce se vedea
 *
 * Acordul de test drive se tipărea din client + mașină tastate separat.
 * Programarea din agendă nu ştia nimic despre hârtie, şi invers. Măsurat în
 * bază pe 22 aug 2026: **33 de programări, 49 de acorduri, ZERO legături**.
 *
 * Ownerul: *„dacă vrei să generezi document test drive de pe modulul de
 * documente, trebuie să selectezi intrarea de test drive, nu client şi mașină
 * individual"*.
 *
 * Probele de aici păzesc DRUMUL: că legătura aleasă pe ecran chiar ajunge în
 * bază, şi că ecranul chiar foloseşte selectorul. Clasa măsurată de mai multe
 * ori în proiect: „paznic angajat, fără tură" — o regulă scrisă, probată, şi pe
 * care n-o cheamă nimeni.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const citeste = (rel: string) => readFileSync(path.join(RADACINA, rel), 'utf8');

/** Taie comentariile — paza trebuie să se sperie de hoţ, nu de descrierea lui. */
function faraComentarii(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((r) => r.replace(/\/\/.*$/, ''))
    .join('\n');
}

const acordCuProgramare = (): DocumentFormData => ({
  ...emptyValues({ document_type: 'test_drive' }),
  test_drive_id: 'td-1',
  customer_id: 'c-1',
  car_id: 'm-1',
  test_drive_date: '2026-08-25T10:00:00.000Z',
  test_drive_route: 'București — Otopeni',
  test_drive_duration: 30,
  test_drive_km_start: 12_000,
});

describe('legătura aleasă pe ecran ajunge în bază', () => {
  it('🟥 `test_drive_id` pleacă spre bază, nu rămâne în formular', () => {
    /* Controlul negativ: scoate rândul `out.test_drive_id = …` din
       `formValuesToInsert` şi proba cade. Fără el, formularul ar cere
       programarea, ar arăta că a primit-o, şi ar trimite mai departe o hârtie
       fără legătură — pe care baza ar refuza-o cu un `23514` de neînţeles. */
    expect(formValuesToInsert(acordCuProgramare()).test_drive_id).toBe('td-1');
  });

  it('celelalte tipuri de document nu poartă legătura cu ele', () => {
    /* O ofertă cu `test_drive_id` pe ea ar fi o hârtie agăţată de o plimbare
       cu care n-are treabă — şi ar ocupa locul unic al programării, blocând
       acordul adevărat. */
    const oferta: DocumentFormData = {
      ...emptyValues({ document_type: 'oferta' }),
      test_drive_id: 'td-1',
      customer_id: 'c-1',
      car_id: 'm-1',
    };
    expect(formValuesToInsert(oferta).test_drive_id).toBeUndefined();
  });

  it('un şir gol nu se trimite ca legătură', () => {
    const gol = { ...acordCuProgramare(), test_drive_id: '' };
    expect(formValuesToInsert(gol).test_drive_id).toBeUndefined();
  });

  it('„Emite acordul" poate deschide formularul cu programarea deja aleasă', () => {
    expect(emptyValues({ document_type: 'test_drive', test_drive_id: 'td-9' }).test_drive_id).toBe(
      'td-9'
    );
    /* Pe orice alt drum rămâne goală — nimeni n-o cere şi nimic n-o inventează. */
    expect(emptyValues({ document_type: 'oferta' }).test_drive_id).toBe('');
  });
});

describe('🟥 ecranul chiar foloseşte poarta', () => {
  const parti = faraComentarii(citeste('src/features/document-form/components/PartiTab.tsx'));

  it('pasul „Părți" randează selectorul de programare', () => {
    expect(parti).toContain('<TestDriveSursaPicker');
  });

  it('clientul şi mașina se blochează pe acord — se citesc din programare', () => {
    /* Controlul negativ: scoate `disabled={esteAcordTestDrive}` de pe cele două
       casete şi proba cade. Fără ele, alegi programarea şi apoi poţi schimba
       clientul — iar hârtia ar spune altceva decât agenda. */
    const disabledPeAcord = parti.match(/disabled=\{esteAcordTestDrive\}/g) ?? [];
    expect(disabledPeAcord.length).toBe(2);
  });

  it('scurtătura „pornește de la o vânzare" nu apare pe acord', () => {
    /* Acordul vine din agendă, nu dintr-o afacere. Două porţi pe acelaşi ecran
       s-ar contrazice: vânzarea ar rescrie clientul ales din programare. */
    expect(parti).toContain('!esteEditare && !esteAcordTestDrive');
  });

  it('🟥 mutaţia care scrie în bază chiar trimite legătura', () => {
    /* Măsurat pe ecran 22 aug 2026: formularul cerea programarea, o arăta
       aleasă, iar la „Creează Document" ieşea „Valoare invalidă — verificați
       câmpurile". Lista de coloane din `createContractRow` e scrisă de mână şi
       sărise exact câmpul nou, deci legătura se pierdea între formular şi bază.

       Controlul negativ: scoate rândul `test_drive_id: input.test_drive_id`
       din `useContractMutations.ts` şi proba cade. */
    const mutatii = faraComentarii(citeste('src/hooks/useContractMutations.ts'));
    expect(mutatii).toContain('test_drive_id: input.test_drive_id ?? null');
  });

  it('adresa `/documente/nou` ştie să ducă programarea mai departe', () => {
    const pagina = faraComentarii(citeste('src/pages/contracts/DocumentFormPage.tsx'));
    expect(pagina).toContain("searchParams.get('testDriveId')");
    expect(pagina).toContain('defaultTestDriveId');
  });
});

describe('🟥 cifrele plimbării nu se pot rescrie pe hârtie', () => {
  const date = faraComentarii(citeste('src/features/document-form/components/DateTab.tsx'));

  it('toate cele cinci rubrici ale plimbării se blochează când vin din programare', () => {
    /* Data, traseul, durata, km plecare, km sosire. Dacă una singură rămâne
       liberă, hârtia poate spune altă oră decât agenda — iar când cineva le
       compară, nu mai ştie care minte. */
    const blocate = date.match(/disabled=\{dinProgramare\}/g) ?? [];
    expect(blocate.length).toBe(5);
  });

  it('şi butonul care copiază KM de pe mașină tace', () => {
    expect(date).toContain('carMileage == null || dinProgramare');
  });
});
