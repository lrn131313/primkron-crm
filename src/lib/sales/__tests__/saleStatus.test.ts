import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CLOSED_SALE_STATUSES,
  isSaleStatus,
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
