import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useFereastraDeStergere } from '../useFereastraDeStergere';

/**
 * 🟥 Bugul, măsurat în browser pe 17 aug 2026, pe clientul „Gabriela Munteanu"
 * (are 2 vânzări și o factură, deci ștergerea lui e OPRITĂ):
 *
 * Deschizi „Șterge client" → fereastra scrie corect „Nu poți șterge acest
 * client. Există: 2 vânzări, 2 documente…", iar butonul roșu e stins.
 * Apeși „Anulează" → la 15 ms, cât fereastra încă e pe ecran:
 *
 *   - lista de blocaje a **dispărut**
 *   - butonul „Șterge definitiv" e **aprins** (`disabled: false`)
 *   - fereastra încă primește clicuri (`pointer-events: auto`)
 *
 * Adică exact în clipa în care dispare, fereastra spune contrariul: „poți".
 *
 * De ce: tot ce se desenează se naște din `customerId`. La închidere devine
 * `null`, întrebările către bază se opresc, `blockers` redevine `undefined` →
 * `blocat` devine `false` → butonul se aprinde.
 *
 * Comparație: un semafor care, exact când se stinge, mai clipește o dată pe
 * verde. Nimeni nu apucă să treacă, dar nu așa se face un semafor.
 */
describe('useFereastraDeStergere', () => {
  const blocaje = [{ id: 'v1', label: '2 vânzări' }];
  const impact = { note: 2 };

  it('cât timp fereastra e deschisă, dă exact ce primește', () => {
    const { result } = renderHook(() =>
      useFereastraDeStergere('client-1', { blocaje, impact, seCalculeaza: false })
    );

    expect(result.current.blocaje).toBe(blocaje);
    expect(result.current.impact).toBe(impact);
    expect(result.current.blocat).toBe(true);
    expect(result.current.seCalculeaza).toBe(false);
    expect(result.current.seInchide).toBe(false);
  });

  it('🟥 la închidere ÎNGHEAȚĂ blocajele, nu le lasă să dispară', () => {
    const { result, rerender } = renderHook(
      ({ id, b }) => useFereastraDeStergere(id, { blocaje: b, impact, seCalculeaza: false }),
      {
        initialProps: { id: 'client-1' as string | null, b: blocaje as typeof blocaje | undefined },
      }
    );

    // Ținta pleacă ȘI întrebarea către bază se oprește — exact ce face React
    // Query când cheia devine `null`.
    rerender({ id: null, b: undefined });

    expect(result.current.blocaje).toBe(blocaje);
    expect(result.current.blocat).toBe(true);
  });

  it('🟥 la închidere spune că se închide, ca butonul roșu să moară pe loc', () => {
    const { result, rerender } = renderHook(
      ({ id }) => useFereastraDeStergere(id, { blocaje: [], impact, seCalculeaza: false }),
      {
        initialProps: { id: 'client-1' as string | null },
      }
    );

    expect(result.current.seInchide).toBe(false);
    rerender({ id: null });
    expect(result.current.seInchide).toBe(true);
  });

  it('🟥 îngheață și „se calculează", ca să nu sară pe „gata" în timp ce dispare', () => {
    const { result, rerender } = renderHook(
      ({ id, calc }) =>
        useFereastraDeStergere(id, { blocaje: undefined, impact: undefined, seCalculeaza: calc }),
      { initialProps: { id: 'client-1' as string | null, calc: true } }
    );

    expect(result.current.seCalculeaza).toBe(true);
    // Omul închide fereastra înainte ca baza să răspundă.
    rerender({ id: null, calc: false });
    expect(result.current.seCalculeaza).toBe(true);
  });

  it('nu amestecă ferestrele: a doua deschidere arată blocajele ei', () => {
    const alteBlocaje = [{ id: 'f9', label: 'Factura F-001' }];
    const { result, rerender } = renderHook(
      ({ id, b }) => useFereastraDeStergere(id, { blocaje: b, impact, seCalculeaza: false }),
      {
        initialProps: { id: 'client-1' as string | null, b: blocaje as typeof blocaje | undefined },
      }
    );

    rerender({ id: null, b: undefined });
    rerender({ id: 'client-2', b: alteBlocaje });

    expect(result.current.blocaje).toBe(alteBlocaje);
    expect(result.current.seInchide).toBe(false);
  });

  it('🟥 ține minte PE CINE întreba, ca titlul facturii să nu se răstoarne', () => {
    // Fereastra facturii scrie „Factura F-001 nu se poate șterge" doar dacă
    // blocajul e chiar ea: `blocaje.some((b) => b.id === tinta)`. Cu ținta
    // plecată, comparația dă „nu" — și titlul devine „Șterge factura — F-001",
    // cu butonul roșu reapărut, exact în timp ce fereastra dispare.
    const eaInsasi = [{ id: 'factura-1', label: 'Factura F-001' }];
    const { result, rerender } = renderHook(
      ({ id, b }) => useFereastraDeStergere(id, { blocaje: b, impact, seCalculeaza: false }),
      {
        initialProps: {
          id: 'factura-1' as string | null,
          b: eaInsasi as typeof eaInsasi | undefined,
        },
      }
    );

    expect(result.current.blocaje?.some((b) => b.id === result.current.tintaAratata)).toBe(true);

    rerender({ id: null, b: undefined });

    expect(result.current.tintaAratata).toBe('factura-1');
    expect(result.current.blocaje?.some((b) => b.id === result.current.tintaAratata)).toBe(true);
  });

  it('🟥 ține și numele din titlu, ca să nu rămână „Factura  nu se poate șterge"', () => {
    // Măsurat în browser pe `PKR-2026-0002`: la închidere titlul pierdea exact
    // 13 caractere — numărul facturii — și rămâneau două spații în locul lui.
    const { result, rerender } = renderHook(
      ({ id, e }) =>
        useFereastraDeStergere(id, {
          blocaje: undefined,
          impact: undefined,
          seCalculeaza: false,
          eticheta: e,
        }),
      {
        initialProps: {
          id: 'factura-1' as string | null,
          e: 'PKR-2026-0002' as string | undefined,
        },
      }
    );

    expect(result.current.eticheta).toBe('PKR-2026-0002');

    // Ecranul golește ȘI eticheta, odată cu ținta.
    rerender({ id: null, e: undefined });

    expect(result.current.eticheta).toBe('PKR-2026-0002');
  });

  it('o fereastră nedeschisă încă nu pretinde că știe ceva', () => {
    const { result } = renderHook(() =>
      useFereastraDeStergere(null, { blocaje: undefined, impact: undefined, seCalculeaza: false })
    );

    expect(result.current.blocaje).toBeUndefined();
    expect(result.current.blocat).toBe(false);
    expect(result.current.seCalculeaza).toBe(false);
  });

  it('lista goală de blocaje înseamnă „nu e blocat", nu „nu știm încă"', () => {
    const { result, rerender } = renderHook(
      ({ b }) => useFereastraDeStergere('client-1', { blocaje: b, impact, seCalculeaza: false }),
      {
        initialProps: { b: [] as Array<{ id: string; label: string }> },
      }
    );

    expect(result.current.blocat).toBe(false);

    // Și la închidere rămâne tot „nu e blocat" — nu se întoarce la blocajele
    // altei ferestre, fiindcă lista goală e un răspuns, nu o lipsă de răspuns.
    rerender({ b: [] });
    expect(result.current.blocat).toBe(false);
  });
});
