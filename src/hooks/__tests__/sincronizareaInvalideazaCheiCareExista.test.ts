import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Sincronizarea în timp real cheamă doar chei care există cu adevărat.
 *
 * ## Ce se vedea
 *
 * Schimbai data ITP a unei mașini, iar cardul „Alerte ITP / RCA" de pe tabloul
 * de bord arăta în continuare alerta veche. Se îndrepta abia la un refresh cu
 * mâna. Măsurat pe 15 aug 2026.
 *
 * ## De ce
 *
 * `useDealershipRealtime` ascultă schimbările din bază şi, la fiecare, strigă
 * numele „rafturilor" de date care trebuie recitite. Pentru masa `cars` striga
 * şi `car-alerts`. **Niciun raft nu se numea aşa.** Cârligul care îl
 * înregistra (`useCarAlerts.ts`) murise demult, iar cardul de pe tablou îşi
 * pune datele pe raftul `itp-rca-alerts`.
 *
 * E ca şi cum ai striga într-o clasă un nume pe care nu-l poartă nimeni:
 * nimeni nu se ridică, şi nimeni nu-ţi spune că ai greşit numele.
 *
 * 🟥 **O invalidare pe o cheie inexistentă nu dă nicio eroare.** Nici
 * TanStack, nici `tsc` n-au ce să reclame — `['car-alerts']` e un şir de
 * caractere perfect valid. Aceeaşi familie cu
 * `feedback_filtru_pe_valoare_inexistenta`.
 *
 * ## Ce cere proba asta
 *
 * Fiecare prefix strigat de sincronizare trebuie să fie un nume care apare şi
 * în vocabularul de chei al aplicaţiei — fie în catalogul `queryKeys.ts`, fie
 * într-un `queryKey:` scris direct într-o componentă.
 *
 * Nu cere ca toate cheile să fie invalidate (multe n-au nevoie). Cere doar ca
 * cine STRIGĂ să strige un nume purtat de cineva.
 */

const RADACINA = process.cwd();

/**
 * Doar CODUL, fără explicaţii.
 *
 * 🟥 Fără tăierea asta, proba se înroşea tocmai fiindcă am scris în comentariu
 * numele greşit pe care l-am scos (`['car-alerts']`). Se verifică ce RULEAZĂ,
 * nu ce e povestit alături.
 */
function doarCodul(sursa: string): string {
  return sursa.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const codSincronizare = doarCodul(
  readFileSync(join(RADACINA, 'src/hooks/useDealershipRealtime.ts'), 'utf8')
);
const codCatalog = readFileSync(join(RADACINA, 'src/lib/queryKeys.ts'), 'utf8');

/** Toate fişierele de cod din `src/`, fără probe. */
function fisiereDeProductie(radacina: string): string[] {
  const gasite: string[] = [];
  for (const nume of readdirSync(radacina)) {
    const cale = join(radacina, nume);
    if (statSync(cale).isDirectory()) {
      if (nume === '__tests__' || nume === 'test') continue;
      gasite.push(...fisiereDeProductie(cale));
    } else if (
      (cale.endsWith('.ts') || cale.endsWith('.tsx')) &&
      !cale.endsWith('.test.ts') &&
      !cale.endsWith('.test.tsx')
    ) {
      gasite.push(cale);
    }
  }
  return gasite;
}

/** Numele strigate la fiecare schimbare din bază, pe toate mesele. */
function prefixeleStrigate(): string[] {
  const blocuri = codSincronizare.match(/invalidatePrefixes:\s*\[[\s\S]*?\n {4}\],/g) ?? [];
  const gasite = new Set<string>();
  for (const bloc of blocuri) {
    for (const m of bloc.matchAll(/\['([^']+)'\]/g)) gasite.add(m[1]);
  }
  return [...gasite].sort();
}

/**
 * Vocabularul de chei al aplicaţiei: primul cuvânt din fiecare cheie.
 *
 * Două izvoare, fiindcă aşa se scriu în cod:
 *   - catalogul (`queryKeys.ts`), unde stă majoritatea;
 *   - `queryKey: ['ceva', …]` scris direct în componentă.
 */
function vocabularulAplicatiei(): Set<string> {
  const cuvinte = new Set<string>();

  /* Din catalog: `nume: ['cuvant', …]` şi `nume: (x) => ['cuvant', …]`. */
  for (const m of codCatalog.matchAll(/^\s{2}\w+:.*?\[\s*'([^']+)'/gm)) cuvinte.add(m[1]);
  for (const m of codCatalog.matchAll(/prefixSauIntreaga\('([^']+)'/g)) cuvinte.add(m[1]);

  /* Din componente şi cârlige, scrise direct. */
  for (const f of fisiereDeProductie(join(RADACINA, 'src'))) {
    const cod = readFileSync(f, 'utf8');
    for (const m of cod.matchAll(/queryKey(?:Prefix)?:\s*\[\s*'([^']+)'/g)) cuvinte.add(m[1]);
  }
  return cuvinte;
}

describe('sincronizarea în timp real strigă nume purtate de cineva', () => {
  const STRIGATE = prefixeleStrigate();

  /* Control negativ: dacă citirea ar da greş (redenumit fişierul, schimbată
     forma configuraţiei), proba de mai jos ar trece pe gol. */
  it('proba chiar are ce citi', () => {
    expect(STRIGATE.length).toBeGreaterThanOrEqual(20);
    expect(STRIGATE).toContain('cars');
    expect(STRIGATE).toContain('sales');
  });

  it('fiecare prefix strigat există în vocabularul aplicaţiei', () => {
    const vocabular = vocabularulAplicatiei();
    expect(vocabular.size).toBeGreaterThan(50);
    const orfane = STRIGATE.filter((p) => !vocabular.has(p));
    expect(orfane).toEqual([]);
  });

  /* 🟥 Cazul măsurat: cardul de pe tabloul de bord chiar se recitea când se
     schimbă o maşină. Numele lui, nu unul apropiat. */
  it('cardul „Alerte ITP / RCA" se recitește când se schimbă o mașină', () => {
    const blocMasini = codSincronizare.match(
      /table:\s*'cars'[\s\S]*?invalidatePrefixes:\s*\[([\s\S]*?)\n {4}\],/
    );
    expect(blocMasini).not.toBeNull();
    expect(blocMasini?.[1]).toContain("['itp-rca-alerts']");
  });

  /* …şi că numele ăla e chiar cel pe care şi-l pune cardul. Legătura e ţinută
     de catalog: dacă cineva schimbă cheia acolo, se schimbă în amândouă. */
  it('cardul își ia cheia din catalog, nu o scrie de mână', () => {
    const card = readFileSync(
      join(RADACINA, 'src/components/dashboard/AlertsItpRcaCard.tsx'),
      'utf8'
    );
    expect(card).toContain('queryKeys.itpRcaAlerts(dealershipId)');
    expect(card).not.toMatch(/queryKey:\s*\['itp-rca-alerts'/);
    expect(codCatalog).toContain("itpRcaAlerts: (dealershipId?: string) => ['itp-rca-alerts'");
  });
});
