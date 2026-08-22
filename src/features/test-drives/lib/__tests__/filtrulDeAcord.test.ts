import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { STARI_ACORD_STINS } from '@/lib/contracts/acordTestDrive';

/**
 * 🟥 Ce se vedea
 *
 * În lista de test drive-uri e o casetă „Acord" cu Toate / Cu acord / Fără
 * acord. Alegeai „Cu acord" şi primeai 12 rânduri.
 *
 * Măsurat pe baza reală, 22 aug 2026: din cele 12, **ZERO** aveau acord. Iar
 * singura programare care chiar are unul (TD-2026-0007) nu apărea în listă,
 * fiindcă e încă „Programat".
 *
 * Cauza: filtrul citea starea PLIMBĂRII, nu existenţa hârtiei —
 * `p_accord = 'signed'` însemna `td.status = 'completed'`. Adică „Cu acord"
 * era de fapt „Finalizat": două lucruri diferite sub acelaşi nume. Şi n-avea
 * cum să însemne altceva — până pe 22 aug nu exista nicio legătură între
 * programare şi hârtie.
 *
 * Comparaţie: butonul de pe uşă scria „Ieşire" şi ducea la depozit. Nu era
 * stricat — era etichetat greşit, şi de asta nimeni nu observa.
 *
 * După reparaţie, acelaşi calcul: 1 rând arătat, 0 minciuni în ambele sensuri,
 * iar cele două jumătăţi acoperă exact toate cele 32 de programări.
 */

const MIGRARI = path.resolve(__dirname, '../../../../..', 'supabase/migrations');

/** Taie comentariile ÎNTÂI — paza trebuie să se sperie de hoţ, nu de descrierea lui. */
function faraComentarii(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n');
}

/** Corpul funcţiei din ULTIMA migrare care chiar o rescrie. */
function corpulLui(nume: string): string {
  const antet = new RegExp(`function\\s+public\\.${nume}\\s*\\(`, 'i');
  const fisiere = readdirSync(MIGRARI)
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .filter((f) => antet.test(faraComentarii(readFileSync(path.join(MIGRARI, f), 'utf8'))));
  expect(fisiere.length, `nicio migrare nu defineşte \`${nume}\``).toBeGreaterThan(0);
  const sql = faraComentarii(readFileSync(path.join(MIGRARI, fisiere[fisiere.length - 1]), 'utf8'));
  const start = sql.search(antet);
  const sfarsit = sql.indexOf('$function$;', start);
  expect(sfarsit, `corpul lui \`${nume}\` nu se închide cu $function$;`).toBeGreaterThan(start);
  return sql.slice(start, sfarsit);
}

describe('🟥 filtrul „Acord" se uită la ACORD, nu la starea plimbării', () => {
  const corp = corpulLui('search_test_drives').toLowerCase();

  it('„Cu acord" întreabă dacă există hârtie', () => {
    /* Controlul negativ: pune la loc `p_accord = 'signed' and td.status =
       'completed'` şi proba cade. */
    expect(corp).toMatch(/p_accord\s*=\s*'signed'\s+and\s+acord\.id\s+is\s+not\s+null/);
    expect(corp).toMatch(/p_accord\s*=\s*'unsigned'\s+and\s+acord\.id\s+is\s+null/);
  });

  it('nu mai există nicio ramură care leagă acordul de starea plimbării', () => {
    /* Cele două `p_accord` de mai sus sunt singurele locuri unde apare
       cuvântul; dacă mai apare unul lângă `status`, cineva a reînviat
       confuzia. */
    const ramuri = corp.match(/p_accord\s*=\s*'[a-z]+'[^)]*/g) ?? [];
    for (const r of ramuri) {
      if (r.includes("'all'")) continue;
      expect(r, `ramura „${r.trim()}" încă se uită la starea plimbării`).not.toMatch(/td\.status/);
    }
  });

  it('„acord viu" e aceeaşi definiţie ca în indexul unic', () => {
    /* Dacă cele două se despart, filtrul numără o hârtie pe care baza o
       consideră plecată — sau invers. */
    const i = corp.indexOf('left join lateral');
    expect(i).toBeGreaterThanOrEqual(0);
    const lateral = corp.slice(i, i + 500);
    expect(lateral).toContain('ct.test_drive_id = td.id');
    expect(lateral).toMatch(/ct\.deleted_at\s+is\s+null/);
    const potrivire = lateral.match(/status\s+not\s+in\s*\(([^)]*)\)/);
    expect(potrivire).not.toBeNull();
    const dinBaza = (potrivire?.[1] ?? '')
      .split(',')
      .map((v) => v.trim().replace(/^'|'$/g, ''))
      .filter(Boolean)
      .sort();
    expect(dinBaza).toEqual([...STARI_ACORD_STINS].sort());
  });

  it('coloana `contract_number` nu mai e goală prin proiectare', () => {
    /* Întorcea `''::text` pe fiecare rând — o coloană moartă pe care n-o citea
       nimeni. Acum poartă numărul acordului, pe ACEEAŞI poziţie: `RETURNS
       TABLE` se potriveşte pe poziţie, nu pe nume, aşa că o coloană mutată ar
       schimba tăcut valorile tuturor celor de după ea. */
    expect(corp).not.toMatch(/''::text\s+as\s+contract_number/);
    expect(corp).toMatch(/coalesce\(acord\.contract_number,\s*''\)::text\s+as\s+contract_number/);
  });
});

describe('🟥 ecranul citeşte numărul, nu-l aruncă', () => {
  const SRC = path.resolve(__dirname, '../../../..');
  const citeste = (rel: string) => readFileSync(path.join(SRC, rel), 'utf8');

  it('mapperul listei duce numărul mai departe', () => {
    /* Coloana venea din bază de la bun început şi mapperul o ignora — de asta
       nimeni n-a observat că filtrul minte. */
    expect(citeste('features/test-drives/hooks/useTestDrives.ts')).toContain(
      'acordNumar: (row.contract_number as string) || null'
    );
  });

  it.each([
    'features/test-drives/components/TestDriveHistoryTable.tsx',
    'features/test-drives/components/TestDrivesMobileCards.tsx',
  ])('%s îl arată', (rel) => {
    /* AMBELE randări. Dacă numărul s-ar vedea doar pe ecranul mare, un agent
       care lucrează de pe telefon ar filtra „Cu acord" pe încredere — exact
       clasa reparată în alt loc, unde pastilele de abonament erau ascunse pe
       telefon şi patronul n-ar fi aflat că-i expiră. */
    expect(citeste(rel)).toContain('td.acordNumar');
  });
});
