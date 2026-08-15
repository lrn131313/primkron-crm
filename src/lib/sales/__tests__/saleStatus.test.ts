import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CLOSED_SALE_STATUSES,
  isSaleStatus,
  OPEN_SALE_STATUSES,
  SALE_STATUS_DELIVERED,
  SALE_STATUS_LOST,
  SALE_STATUSES,
} from '@/lib/sales/saleStatus';

describe('SALE_STATUSES', () => {
  it('conține exact statusurile din `sales_status_check`', () => {
    expect([...SALE_STATUSES]).toEqual([
      'prospect',
      'calificat',
      'oferta',
      'negociere',
      'castigat',
      'contract_semnat',
      'pregatire_livrare',
      'livrat',
      'pierdut',
    ]);
  });

  it('nu conține ortografiile englezeşti care au golit tabloul de bord', () => {
    // `delivered` şi `cancelled` au stat luni de zile în filtrele de pe
    // dashboard fără să se potrivească cu vreun rând. PostgREST nu se plânge
    // de o valoare inexistentă — întoarce zero rânduri, adică exact ce ar
    // arăta un dealer fără vânzări.
    expect(isSaleStatus('delivered')).toBe(false);
    expect(isSaleStatus('cancelled')).toBe(false);
    expect(isSaleStatus('livrat')).toBe(true);
    expect(isSaleStatus('pierdut')).toBe(true);
  });

  it('stările terminale sunt livrat şi pierdut', () => {
    expect([...CLOSED_SALE_STATUSES]).toEqual([SALE_STATUS_DELIVERED, SALE_STATUS_LOST]);
    for (const status of CLOSED_SALE_STATUSES) {
      expect(isSaleStatus(status)).toBe(true);
    }
  });

  /**
   * Cererea ownerului, 15 aug 2026: „vânzările fără status disponibil pentru a
   * proceda mai departe spre finalizarea vânzării nu trebuie să apară în
   * opțiuni de selectare."
   *
   * 🟥 Cele două liste trebuie să acopere TOATE stările, fără suprapunere. O
   * stare care ar cădea între ele n-ar fi nici oferită, nici exclusă conştient
   * — exact scăparea tăcută pe care o repară `S_A_TERMINAT`.
   */
  it('deschise + închise acoperă exact toate stările, fără suprapunere', () => {
    expect([...OPEN_SALE_STATUSES, ...CLOSED_SALE_STATUSES].sort()).toEqual(
      [...SALE_STATUSES].sort()
    );
    for (const status of OPEN_SALE_STATUSES) {
      expect(CLOSED_SALE_STATUSES).not.toContain(status);
    }
  });

  it('cele şapte deschise sunt cele de dinaintea încheierii', () => {
    expect([...OPEN_SALE_STATUSES]).toEqual([
      'prospect',
      'calificat',
      'oferta',
      'negociere',
      'castigat',
      'contract_semnat',
      'pregatire_livrare',
    ]);
  });
});

describe('consumatorii de pe tabloul de bord', () => {
  /**
   * Codul fişierului FĂRĂ comentarii. Comentariile citează intenţionat
   * ortografiile greşite ca să explice bug-ul; ele n-au voie să pice testul,
   * dar un filtru real cu aceleaşi şiruri da.
   */
  const src = (relativ: string) =>
    readFileSync(join(process.cwd(), 'src/components/dashboard', relativ), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');

  it('nu mai filtrează pe statusuri de vânzare inexistente', () => {
    // Un test pe fişier, nu pe comportament, fiindcă bug-ul e literalmente un
    // şir greşit într-un filtru: nicio aserţiune pe rezultat nu-l prinde fără
    // o bază de date reală, dar prezenţa şirului îl prinde instant.
    //
    // `delivered` nu e status valid nicăieri în aplicaţie — nici pentru
    // vânzări, nici pentru task-uri — deci se poate interzice peste tot.
    for (const fisier of ['RecentSalesCard.tsx', 'StatsCards.tsx']) {
      expect(src(fisier)).not.toMatch(/'delivered'|"delivered"/);
    }
    // `cancelled` NU se poate interzice la fel: e status real de task
    // (`tasks.status`), doar de vânzare nu e. Deci se verifică numai fişierul
    // care vorbeşte exclusiv despre vânzări.
    expect(src('RecentSalesCard.tsx')).not.toMatch(/'cancelled'|"cancelled"/);
    // …iar în StatsCards singura apariţie permisă e lista de task-uri.
    const aparitii = [...src('StatsCards.tsx').matchAll(/'cancelled'/g)];
    expect(aparitii).toHaveLength(1);
    expect(src('StatsCards.tsx')).toMatch(/CLOSED_TASK_STATUSES = \[[^\]]*'cancelled'/);
  });

  it('„Vânzări recente" cere livrat', () => {
    expect(src('RecentSalesCard.tsx')).toMatch(/SALE_STATUS_DELIVERED/);
  });
});

/**
 * 🟥 Pe 28 iul 2026, fişierul canonic scria negru pe alb că
 * `useCustomerDetailsStats.ts` păstrase AMBELE ortografii — dar nu l-a reparat
 * nimeni. A mai stat aşa 18 zile.
 *
 * Ce costa: `filter(s => s.status !== 'cancelled')` trebuia să scoată afacerile
 * moarte din bani. `cancelled` nu se potriveşte cu nicio vânzare, deci nu
 * scotea nimic. Măsurat pe 15 aug 2026, pe date reale: fişa clientei **Larisa
 * Pavel** arăta „183.526 RON Restant" (35.000 € × 5,2436) pentru singura ei
 * afacere — una PIERDUTĂ. La fel „Velocity Motors SRL", 35.200 €.
 *
 * Pe pagina clientului scria că datorează bani pentru o vânzare care nu se va
 * întâmpla niciodată.
 */
describe('cifrele de pe fişa clientului', () => {
  const cod = readFileSync(join(process.cwd(), 'src/hooks/useCustomerDetailsStats.ts'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

  it('nu mai are „delivered" nicăieri', () => {
    expect(cod).not.toMatch(/'delivered'|"delivered"/);
  });

  it('singurul „cancelled" rămas e cel al SARCINILOR, nu al vânzărilor', () => {
    // `cancelled` e status real de task (`tasks.status`), deci nu se poate
    // interzice de-a dreptul — se verifică doar că a rămas unul singur, şi că
    // e pe filtrul de sarcini.
    expect([...cod.matchAll(/'cancelled'/g)]).toHaveLength(1);
    expect(cod).toMatch(/tasks\.filter[\s\S]{0,120}'cancelled'/);
  });

  it('foloseşte vocabularul canonic, nu şiruri scrise de mână', () => {
    expect(cod).toMatch(/from '@\/lib\/sales\/saleStatus'/);
  });
});
