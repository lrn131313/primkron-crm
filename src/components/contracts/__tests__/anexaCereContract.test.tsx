import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AnnexParentPickerDialog } from '@/components/contracts/linking/AnnexParentPickerDialog';
import type { CandidatEvaluat } from '@/lib/contracts/annexMatching';

/**
 * Nicio anexă fără contract cadru.
 *
 * # Ce se vedea
 *
 * În CRM stau 12 anexe care nu atârnă de niciun contract: 6 specificaţii, 5
 * procese-verbale de predare-primire şi un acord GDPR. Pe hârtie, fiecare e o
 * foaie care spune „anexă la contractul…" şi nu termină propoziţia.
 *
 * De când anexa îşi ia numărul DE PE contract (răspunsul 13), o anexă fără
 * părinte n-are nici măcar cum să se numească. E ca pagina 7 dintr-o carte,
 * ruptă şi pusă singură pe masă.
 *
 * # Ce s-a schimbat
 *
 * Owner, 9 aug 2026: „ştiu că unele anexe n-au contract, de acum nu se va mai
 * putea." Cele 12 vechi rămân neatinse — se repară din panoul de legare — dar
 * niciun drum nou nu mai naşte una.
 *
 * Erau TREI portiţe, şi toate trei s-au închis:
 *   1. bifa „Contract cadru" din dialogul de pachet, care se putea stinge
 *   2. butonul „Fără contract cadru" din selectorul de contract
 *   3. butonul „Desfă legătura" de pe fişa anexei
 *
 * Paza adevărată e în bază: `contracts_anexa_cere_parinte`. O regulă care
 * trăieşte doar în interfaţă e o sugestie pentru cine intră pe uşa din faţă —
 * importurile şi funcţiile bazei intră pe din dos.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const citeste = (rel: string) => readFileSync(path.join(RADACINA, rel), 'utf-8');

/**
 * Fişierul fără comentarii.
 *
 * Prima formă a testului căuta „Desfă legătura" în tot fişierul şi pica — pe
 * comentariul MEU, care explică de ce butonul a plecat. Un test care se
 * împiedică de propria explicaţie te învaţă să nu mai explici.
 *
 * Se verifică CODUL. Prozei i se dă voie să pomenească ce a fost.
 */
const doarCodul = (sursa: string) =>
  sursa
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter((linie) => !/^\s*(\/\/|\*)/.test(linie))
    .join('\n');

const MIGRARE = citeste('supabase/migrations/20260809190342_anexa_noua_cere_contract_parinte.sql');
const RAND = doarCodul(citeste('src/components/contracts/linking/AnnexParentRow.tsx'));
const FORMULAR = doarCodul(citeste('src/pages/contracts/DocumentFormPage.tsx'));
const LEGARE = citeste('src/hooks/useAnnexLinking.ts');

vi.mock('@/hooks/useContracts', () => ({
  getContractTypeInfo: () => ({ label: 'Anexa 2 — Acord GDPR', requiresCar: false }),
}));

const CANDIDAT: CandidatEvaluat = {
  parinte: {
    id: 'p1',
    contract_number: 'CTR-2026-0007',
    customer_id: 'c1',
    car_id: null,
    status: 'draft',
    created_at: '2026-08-01T10:00:00Z',
  },
  eligibil: true,
} as CandidatEvaluat;

describe('selectorul de contract', () => {
  it('🟥 nu mai are ieşirea „Fără contract cadru"', () => {
    render(
      <AnnexParentPickerDialog
        open
        documentType="gdpr"
        candidati={[CANDIDAT]}
        isPending={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect(screen.queryByText('Fără contract cadru')).toBeNull();
    // Ieşirile rămase: alegi un contract, sau te întorci în formular.
    expect(screen.getByRole('button', { name: 'Anulează' })).toBeInTheDocument();
    expect(screen.getByText('CTR-2026-0007')).toBeInTheDocument();
  });

  it('când toate contractele au deja anexa, spune ce se face mai departe', () => {
    // Fără ieşirea „Fără contract cadru", cazul ăsta ar fi fost un perete: o
    // listă întreagă de butoane stinse şi niciun cuvânt despre ce urmează.
    render(
      <AnnexParentPickerDialog
        open
        documentType="gdpr"
        candidati={[{ ...CANDIDAT, eligibil: false }]}
        isPending={false}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />
    );

    expect(screen.getByText(/creează întâi un contract cadru nou/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Atașează' })).toBeDisabled();
  });
});

describe('cele trei portiţe', () => {
  it('„Desfă legătura" a plecat de pe fişa anexei', () => {
    // Control: butonul rămas e chiar în codul citit, nu s-a pierdut la
    // curăţarea de comentarii. Fără el, testul de mai jos ar trece pe gol.
    expect(RAND).toContain('Schimbă contractul');

    expect(RAND).not.toContain('Desfă legătura');
    expect(RAND).not.toContain('parinteId: null');
  });

  it('formularul nu mai scrie niciunde un părinte gol', () => {
    expect(FORMULAR).toContain('parent_contract_id: parent.id');

    expect(FORMULAR).not.toContain('parent_contract_id: null');
    expect(FORMULAR).not.toContain('fără contract cadru');
  });

  it('mutaţia de legare nu mai primeşte `null` nici măcar ca tip', () => {
    // Tipul e prima poartă: opreşte cererea la compilare, nu la o eroare roşie.
    expect(LEGARE).toMatch(/parinteId:\s*string\s*}/);
    expect(LEGARE).not.toMatch(/parinteId:\s*string\s*\|\s*null/);
  });
});

describe('paza din bază', () => {
  it('cere părinte doar pentru cele trei tipuri de anexă', () => {
    expect(MIGRARE).toContain("document_type not in ('anexa_spec', 'gdpr', 'pvr')");
    expect(MIGRARE).toContain('parent_contract_id is not null');
  });

  it('🟥 e NOT VALID — cele 12 rânduri vechi rămân neatinse', () => {
    // Regula proiectului: datele vechi nu sunt criteriu de design, dar nici nu
    // se ghicesc. Fără `not valid`, migrarea ar fi picat pe ele sau, mai rău,
    // cineva ar fi fost tentat să le inventeze un părinte.
    expect(MIGRARE).toMatch(/not valid/);
  });
});
