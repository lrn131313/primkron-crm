import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSesiuneImpartita } from '@/hooks/useSesiuneImpartita';

/**
 * Paznicul sesiunii împărțite cu site-ul de prezentare.
 *
 * Ce păzește: te deloghezi pe `primkron.ro`, iar tabul de CRM deschis rămâne
 * cu meniul și numele tale pe ecran, dar cu toate listele goale. Arată ca o
 * aplicație stricată, nu ca o delogare.
 *
 * 🟥 Jumătate din teste sunt controale negative. Un paznic prea zelos e mai rău
 * decât niciunul: dacă dă omul afară la prima pană de rețea, îi închide
 * aplicația în mijlocul unei facturi.
 */

const getSession = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { auth: { getSession: () => getSession() } },
}));

/** Simulează întoarcerea omului în tab. */
const revinoInTab = async () => {
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  await act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
  });
};

describe('useSesiuneImpartita', () => {
  beforeEach(() => {
    getSession.mockReset();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('anunță când sesiunea a dispărut între timp', async () => {
    // Exact cazul din viața reală: delogare pe site, întoarcere în tabul de CRM.
    getSession.mockResolvedValue({ data: { session: null } });
    const laDisparitie = vi.fn();

    renderHook(() => useSesiuneImpartita(true, laDisparitie));
    await revinoInTab();

    expect(laDisparitie).toHaveBeenCalled();
  });

  it('🟥 control negativ: NU anunță cât timp sesiunea e pe loc', () => {
    getSession.mockResolvedValue({ data: { session: { access_token: 'x' } } });
    const laDisparitie = vi.fn();

    renderHook(() => useSesiuneImpartita(true, laDisparitie));
    return revinoInTab().then(() => {
      expect(laDisparitie).not.toHaveBeenCalled();
    });
  });

  it('🟥 control negativ: o pană de rețea NU e o delogare', async () => {
    /* Cauza regulii: dacă am da omul afară la prima verificare picată, o
       secundă de internet prost i-ar închide aplicația în mijlocul unei
       facturi. Tăcerea e alegerea corectă aici. */
    getSession.mockRejectedValue(new Error('network down'));
    const laDisparitie = vi.fn();

    renderHook(() => useSesiuneImpartita(true, laDisparitie));
    await revinoInTab();

    expect(laDisparitie).not.toHaveBeenCalled();
  });

  it('🟥 control negativ: nu întreabă deloc cât timp nu avem sesiune', async () => {
    // Altfel ecranul de login ar porni un ceas care cere la nesfârşit ceva ce
    // ştim deja că lipseşte.
    const laDisparitie = vi.fn();

    renderHook(() => useSesiuneImpartita(false, laDisparitie));
    await revinoInTab();
    await act(async () => {
      vi.advanceTimersByTime(5 * 60_000);
      await Promise.resolve();
    });

    expect(getSession).not.toHaveBeenCalled();
    expect(laDisparitie).not.toHaveBeenCalled();
  });

  it('verifică şi singur, pentru tabul lăsat deschis pe al doilea monitor', async () => {
    getSession.mockResolvedValue({ data: { session: null } });
    const laDisparitie = vi.fn();

    renderHook(() => useSesiuneImpartita(true, laDisparitie));
    await act(async () => {
      vi.advanceTimersByTime(60_000);
      await Promise.resolve();
    });

    expect(laDisparitie).toHaveBeenCalled();
  });

  it('🟥 control negativ: după demontare nu mai anunță nimic', async () => {
    // Un apel întârziat care se întoarce după ce componenta a dispărut ar
    // însemna o delogare pornită de un ecran care nu mai există.
    getSession.mockResolvedValue({ data: { session: null } });
    const laDisparitie = vi.fn();

    const { unmount } = renderHook(() => useSesiuneImpartita(true, laDisparitie));
    unmount();
    await act(async () => {
      vi.advanceTimersByTime(5 * 60_000);
      await Promise.resolve();
    });

    expect(laDisparitie).not.toHaveBeenCalled();
  });
});
