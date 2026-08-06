import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  reseteazaCeasulSesiunii,
  useExpirareSesiune,
  ZILE_INACTIVITATE,
  ZILE_PLAFON,
} from '@/hooks/useExpirareSesiune';

/**
 * Sesiunea nu mai ține la nesfârșit.
 *
 * 🟥 Aici controalele negative contează mai mult decât cele pozitive. O regulă
 * de expirare prea zeloasă nu se vede ca un bug — se vede ca o aplicație care
 * te dă afară din senin, în mijlocul unei facturi. Cine o pățește de două ori
 * nu mai raportează, doar nu mai are încredere.
 */

const O_ZI = 24 * 60 * 60 * 1000;
const CHEIE_ACTIVITATE = 'primkron.ultima-activitate';
const CHEIE_INCEPUT = 'primkron.sesiune-inceputa';

const acum = () => Date.now();
const cuZileInUrma = (zile: number) => String(acum() - zile * O_ZI);

describe('useExpirareSesiune', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('dă afară după prea multe zile de neatingere', () => {
    localStorage.setItem(CHEIE_ACTIVITATE, cuZileInUrma(ZILE_INACTIVITATE + 1));
    localStorage.setItem(CHEIE_INCEPUT, cuZileInUrma(ZILE_INACTIVITATE + 1));
    const laExpirare = vi.fn();

    renderHook(() => useExpirareSesiune(true, laExpirare));

    expect(laExpirare).toHaveBeenCalledTimes(1);
    expect(laExpirare.mock.calls[0][0]).toContain(String(ZILE_INACTIVITATE));
  });

  it('dă afară la plafon, chiar dacă omul a intrat azi', () => {
    localStorage.setItem(CHEIE_ACTIVITATE, String(acum()));
    localStorage.setItem(CHEIE_INCEPUT, cuZileInUrma(ZILE_PLAFON + 1));
    const laExpirare = vi.fn();

    renderHook(() => useExpirareSesiune(true, laExpirare));

    expect(laExpirare).toHaveBeenCalledTimes(1);
    expect(laExpirare.mock.calls[0][0]).toContain('90');
  });

  it('🟥 control negativ: un agent care lucrează zilnic nu simte NIMIC', () => {
    localStorage.setItem(CHEIE_ACTIVITATE, cuZileInUrma(1));
    localStorage.setItem(CHEIE_INCEPUT, cuZileInUrma(30));
    const laExpirare = vi.fn();

    renderHook(() => useExpirareSesiune(true, laExpirare));

    expect(laExpirare).not.toHaveBeenCalled();
  });

  it('🟥 control negativ: exact pe muchie NU dă afară', () => {
    // O zi de 13,9 zile nu e „peste 14". Cine rotunjeşte greşit aici scoate
    // omul afară cu o zi mai devreme, iar el n-are cum să înţeleagă de ce.
    localStorage.setItem(CHEIE_ACTIVITATE, cuZileInUrma(ZILE_INACTIVITATE - 0.1));
    localStorage.setItem(CHEIE_INCEPUT, cuZileInUrma(ZILE_INACTIVITATE));
    const laExpirare = vi.fn();

    renderHook(() => useExpirareSesiune(true, laExpirare));

    expect(laExpirare).not.toHaveBeenCalled();
  });

  it('🟥 control negativ: primul om de după livrare NU e dat afară', () => {
    /* Cel mai periculos caz. Utilizatorii de azi n-au ceasurile astea în
       browser. Dacă „lipseşte" ar însemna „foarte vechi", TOŢI ar fi delogaţi
       la prima încărcare de după livrare — un incident de proporţii, dintr-o
       linie de cod. Lipsa înseamnă „porneşte ceasul acum". */
    const laExpirare = vi.fn();

    renderHook(() => useExpirareSesiune(true, laExpirare));

    expect(laExpirare).not.toHaveBeenCalled();
    expect(localStorage.getItem(CHEIE_ACTIVITATE)).not.toBeNull();
    expect(localStorage.getItem(CHEIE_INCEPUT)).not.toBeNull();
  });

  it('🟥 control negativ: nu face nimic cât nu există sesiune', () => {
    localStorage.setItem(CHEIE_ACTIVITATE, cuZileInUrma(ZILE_INACTIVITATE + 5));
    const laExpirare = vi.fn();

    renderHook(() => useExpirareSesiune(false, laExpirare));

    expect(laExpirare).not.toHaveBeenCalled();
  });

  it('🟥 o valoare stricată în stocare nu e dovadă că sesiunea e veche', () => {
    localStorage.setItem(CHEIE_ACTIVITATE, 'anul trecut');
    localStorage.setItem(CHEIE_INCEPUT, '');
    const laExpirare = vi.fn();

    renderHook(() => useExpirareSesiune(true, laExpirare));

    expect(laExpirare).not.toHaveBeenCalled();
  });

  it('verifică ÎNAINTE să marcheze activitate — altfel n-ar expira niciodată', () => {
    /* Ordinea e totul. Dacă deschiderea aplicaţiei ar rescrie întâi ora, o
       revenire după trei săptămâni şi-ar şterge singură dovada, iar regula n-ar
       putea să se aplice NICIODATĂ. Testul păzeşte exact ordinea. */
    localStorage.setItem(CHEIE_ACTIVITATE, cuZileInUrma(ZILE_INACTIVITATE + 7));
    localStorage.setItem(CHEIE_INCEPUT, cuZileInUrma(ZILE_INACTIVITATE + 7));
    const laExpirare = vi.fn();

    renderHook(() => useExpirareSesiune(true, laExpirare));

    expect(laExpirare).toHaveBeenCalled();
  });

  it('atingerea ecranului împinge ceasul mai departe', () => {
    localStorage.setItem(CHEIE_ACTIVITATE, cuZileInUrma(2));
    localStorage.setItem(CHEIE_INCEPUT, cuZileInUrma(2));
    const laExpirare = vi.fn();

    renderHook(() => useExpirareSesiune(true, laExpirare));
    const dupaMontare = Number(localStorage.getItem(CHEIE_ACTIVITATE));

    expect(acum() - dupaMontare).toBeLessThan(2000);
    expect(laExpirare).not.toHaveBeenCalled();
  });

  it('delogarea şterge ceasurile, ca sesiunea următoare să pornească curat', () => {
    localStorage.setItem(CHEIE_ACTIVITATE, cuZileInUrma(20));
    localStorage.setItem(CHEIE_INCEPUT, cuZileInUrma(20));

    reseteazaCeasulSesiunii();

    expect(localStorage.getItem(CHEIE_ACTIVITATE)).toBeNull();
    expect(localStorage.getItem(CHEIE_INCEPUT)).toBeNull();
  });

  it('🟥 control negativ: după demontare, ceasul nu mai bate', async () => {
    localStorage.setItem(CHEIE_ACTIVITATE, String(acum()));
    localStorage.setItem(CHEIE_INCEPUT, String(acum()));
    const laExpirare = vi.fn();

    const { unmount } = renderHook(() => useExpirareSesiune(true, laExpirare));
    unmount();
    // Îmbătrânim stocarea DUPĂ demontare.
    localStorage.setItem(CHEIE_ACTIVITATE, cuZileInUrma(ZILE_INACTIVITATE + 3));
    await act(async () => {
      vi.advanceTimersByTime(30 * 60_000);
      await Promise.resolve();
    });

    expect(laExpirare).not.toHaveBeenCalled();
  });
});
