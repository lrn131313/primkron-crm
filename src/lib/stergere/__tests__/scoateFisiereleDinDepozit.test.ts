import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Brațul care chiar scoate fișierele din depozit.
 *
 * Regula pe care o păzesc probele de aici, și care e ușor de stricat fără să
 * observe cineva: **o eroare de depozit NU se aruncă mai departe.** Când se
 * ajunge aici, rândul e deja șters din bază. Dacă funcția ar arunca, omul ar
 * citi „ștergerea a eșuat" despre o ștergere care a reușit — s-ar duce să
 * verifice, ar găsi rândul dispărut, și de-atunci n-ar mai crede ce scrie pe
 * ecran. Paguba adevărată e doar un fișier orfan, pe care îl vede numai adminul.
 *
 * De asta se raportează la Sentry și se merge mai departe — inclusiv la găleata
 * următoare, care poate să meargă.
 */

const remove = vi.fn();
const from = vi.fn((_galeata: string) => ({ remove }));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: (galeata: string) => from(galeata) } },
}));

import { scoateFisiereleDinDepozit } from '../fisiereDeScos';

const FISIERE = [
  { galeata: 'customer-files', cale: 'firma/1/buletin.jpg' },
  { galeata: 'customer-files', cale: 'firma/1/contract.pdf' },
  { galeata: 'test-drive-documents', cale: 'firma/td/acord.pdf' },
];

/** Cum răspunde Supabase pe bune: lista obiectelor CHIAR şterse, plus `error`.
 *  Mock-ul de dinainte întorcea doar `{error: null}` — o formă care nu există în
 *  realitate. Din cauza asta testele treceau peste bugul „a răspuns ok şi n-a
 *  şters nimic": nu-l puteau nici măcar exprima. */
const auPlecat = (cai: string[]) => ({ data: cai.map((name) => ({ name })), error: null });

beforeEach(() => {
  remove.mockReset();
  from.mockClear();
  remove.mockImplementation(async (cai: string[]) => auPlecat(cai));
});

describe('scoateFisiereleDinDepozit', () => {
  it('cere o singură dată per găleată, cu toate căile ei', async () => {
    const scoase = await scoateFisiereleDinDepozit(FISIERE, 'probă');

    expect(from).toHaveBeenCalledTimes(2);
    expect(remove).toHaveBeenCalledWith(['firma/1/buletin.jpg', 'firma/1/contract.pdf']);
    expect(remove).toHaveBeenCalledWith(['firma/td/acord.pdf']);
    expect(scoase).toBe(3);
  });

  it('nu atinge depozitul când n-are ce scoate', async () => {
    for (const nimic of [null, undefined, [], 'nu e listă', { fisiere: [] }]) {
      expect(await scoateFisiereleDinDepozit(nimic, 'probă')).toBe(0);
    }
    expect(from).not.toHaveBeenCalled();
  });

  it('NU aruncă eroarea mai departe când depozitul refuză', async () => {
    remove.mockResolvedValue({ data: null, error: new Error('nu ai voie') });

    // Dacă asta ar arunca, omul ar vedea „eroare" după o ștergere reușită.
    await expect(scoateFisiereleDinDepozit(FISIERE, 'probă')).resolves.toBe(0);
  });

  it('merge mai departe la găleata următoare după un refuz', async () => {
    remove
      .mockResolvedValueOnce({ data: null, error: new Error('prima găleată refuză') })
      .mockImplementationOnce(async (cai: string[]) => auPlecat(cai));

    // Numără doar ce a plecat cu adevărat: a doua găleată, o cale.
    expect(await scoateFisiereleDinDepozit(FISIERE, 'probă')).toBe(1);
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it('raportează refuzul, cu faza și contextul primite', async () => {
    remove.mockResolvedValue({ data: null, error: new Error('nu ai voie') });
    const captureException = vi.fn();
    vi.stubGlobal('window', { Sentry: { captureException } });

    await scoateFisiereleDinDepozit(
      [{ galeata: 'customer-files', cale: 'a.jpg' }],
      'delete_customer.storage_remove',
      { customerId: 'c-1' }
    );

    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException.mock.calls[0][1]).toEqual({
      extra: {
        phase: 'delete_customer.storage_remove',
        galeata: 'customer-files',
        customerId: 'c-1',
      },
    });
    vi.unstubAllGlobals();
  });

  it('🟥 nu crede un „ok" gol: depozitul poate răspunde bine și să nu șteargă nimic', async () => {
    // Măsurat pe 17 aug 2026, pe găleata `task-attachments`: politica cerea ca
    // ștergătorul să fie chiar cel care a urcat fișierul. Patronul nu era, deci
    // Supabase a răspuns `200 success` cu listă goală — și fișierul a rămas.
    // Un coș de gunoi cu fund fals: capacul se închide, hârtia nu pleacă.
    remove.mockResolvedValue({ data: [], error: null });

    expect(await scoateFisiereleDinDepozit(FISIERE, 'probă')).toBe(0);
  });

  it('numără doar câte au plecat, când pleacă doar o parte', async () => {
    remove.mockResolvedValue({ data: [{ name: 'firma/1/buletin.jpg' }], error: null });

    // Două găleți × „a plecat una" = 2, nu 3 câte s-au cerut.
    expect(await scoateFisiereleDinDepozit(FISIERE, 'probă')).toBe(2);
  });

  it('raportează refuzul tăcut, cu câte s-au cerut și câte au plecat', async () => {
    remove.mockResolvedValue({ data: [], error: null });
    const captureException = vi.fn();
    vi.stubGlobal('window', { Sentry: { captureException } });

    await scoateFisiereleDinDepozit(
      [{ galeata: 'task-attachments', cale: 'firma/1/a.png' }],
      'delete_task.storage_remove',
      { taskId: 't-1' }
    );

    expect(captureException).toHaveBeenCalledTimes(1);
    const [eroare, optiuni] = captureException.mock.calls[0];
    expect(String(eroare.message)).toContain('a scos 0 din 1');
    expect(optiuni.extra).toMatchObject({ cerute: 1, plecate: 0, taskId: 't-1' });
    vi.unstubAllGlobals();
  });
});
