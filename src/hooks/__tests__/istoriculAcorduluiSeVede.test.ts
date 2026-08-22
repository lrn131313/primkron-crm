import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Cine SCRIE în jurnal şi cine CITEŞTE trebuie să folosească acelaşi cuvânt.
 *
 * ## Ce se vedea
 *
 * Fişa acordului TD-2026-0007, fila „Activitate", măsurat în browser pe
 * 22 aug 2026: **„Nicio activitate înregistrată."** — deşi în bază exista
 * rândul care spune când s-a făcut acordul şi cine l-a făcut.
 *
 * ## De ce
 *
 * Jurnalul are o rubrică `entity_type` (despre ce fel de lucru e rândul).
 * Scriitorul şi cititorii foloseau cuvinte diferite:
 *
 *     scria   useContractMutations   → 'test_drives'  (plural)
 *     citea   fişa documentului      → 'contracts'
 *     citea   fişa programării       → 'test_drive'   (singular)
 *
 * Cuvântul `'test_drives'` nu-l citea NIMENI. Comparaţie: pui eticheta pe dosar
 * într-un alfabet pe care niciun sertar nu-l are.
 *
 * ## Ce apără proba
 *
 * Citeşte SURSA celor două părţi şi cere ca fiecare cuvânt scris să fie unul pe
 * care chiar îl citeşte cineva. Nu compară codul cu el însuşi: scriitorul e
 * într-un fişier, cititorii în altele.
 */

const RADACINA = process.cwd();

function faraComentarii(cale: string): string {
  const brut = readFileSync(join(RADACINA, cale), 'utf8');
  // 🟥 Comentariile DESCRIU cuvântul greşit — paza n-are voie să se sperie de
  // descrierea hoţului.
  return brut.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/** Ce `entity_type` scrie fişierul ăsta în jurnal. */
function cuvinteScrise(cale: string): string[] {
  const cod = faraComentarii(cale);
  return [...cod.matchAll(/entityType:\s*(?:[^,\n]*\?\s*)?'([^']+)'(?:\s*:\s*'([^']+)')?/g)]
    .flatMap((m) => [m[1], m[2]])
    .filter((x): x is string => !!x);
}

/** Ce `entity_type` filtrează fişierul ăsta când citeşte. */
function cuvinteCitite(cale: string): string[] {
  const cod = faraComentarii(cale);
  return [
    ...[...cod.matchAll(/\.eq\(\s*'entity_type'\s*,\s*'([^']+)'/g)].map((m) => m[1]),
    ...[...cod.matchAll(/td:\s*\[([^\]]*)\]/g)].flatMap((m) =>
      [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1])
    ),
  ];
}

const SCRIITOR = 'src/hooks/useContractMutations.ts';
const CITITORI = [
  'src/pages/contracts/DocumentDetailPage.tsx',
  'src/features/test-drives/hooks/useTestDriveExtras.ts',
  'src/components/customers/ActivityTab.tsx',
  'src/components/cars/detail/CarActivityTab.tsx',
];

describe('🟥 istoricul acordului de test drive nu se scrie într-o limbă moartă', () => {
  const scrise = new Set(cuvinteScrise(SCRIITOR));
  const citite = new Set(CITITORI.flatMap(cuvinteCitite));

  it('scriitorul chiar scrie ceva', () => {
    expect(scrise.size).toBeGreaterThan(0);
  });

  it('cititorii chiar filtrează ceva', () => {
    expect(citite.size).toBeGreaterThan(0);
  });

  it.each([...scrise])('cuvântul „%s" e citit de cineva', (cuvant) => {
    expect([...citite]).toContain(cuvant);
  });

  it('🟥 „test_drives" (plural) nu mai apare nicăieri — nici scris, nici citit', () => {
    expect([...scrise]).not.toContain('test_drives');
    expect([...citite]).not.toContain('test_drives');
  });

  it('fişa documentului filtrează exact cuvântul pe care-l scrie scriitorul', () => {
    expect(cuvinteCitite('src/pages/contracts/DocumentDetailPage.tsx')).toContain('contracts');
    expect([...scrise]).toContain('contracts');
  });
});
