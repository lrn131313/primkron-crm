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

/** O întrebare care S-A ÎNTORS cu răspunsul dat. */
const raspuns = <T>(data: T) => ({ data, isLoading: false, refetch: () => {} });
/** O întrebare încă în drum. */
const inDrum = { data: undefined, isLoading: true, refetch: () => {} };
/** 🟥 O întrebare care s-a oprit FĂRĂ răspuns — reţea căzută, `enabled` fals,
 *  eroare. Toate arată la fel din afară: date goale, `isLoading` fals. */
const faraRaspunsQ = { data: undefined, isLoading: false, refetch: () => {} };

describe('useFereastraDeStergere', () => {
  const blocaje = [{ id: 'v1', label: '2 vânzări' }];
  const impact = { note: 2 };

  it('cât timp fereastra e deschisă, dă exact ce primește', () => {
    const { result } = renderHook(() =>
      useFereastraDeStergere('client-1', { blocaje: raspuns(blocaje), impact: raspuns(impact) })
    );

    expect(result.current.blocaje).toBe(blocaje);
    expect(result.current.impact).toBe(impact);
    expect(result.current.blocat).toBe(true);
    expect(result.current.seCalculeaza).toBe(false);
    expect(result.current.seInchide).toBe(false);
  });

  it('🟥 la închidere ÎNGHEAȚĂ blocajele, nu le lasă să dispară', () => {
    const { result, rerender } = renderHook(
      ({ id, b }) => useFereastraDeStergere(id, { blocaje: raspuns(b), impact: raspuns(impact) }),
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
      ({ id }) => useFereastraDeStergere(id, { blocaje: raspuns([]), impact: raspuns(impact) }),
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
        useFereastraDeStergere(id, {
          blocaje: calc ? inDrum : raspuns([]),
          impact: calc ? inDrum : raspuns(impact),
        }),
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
      ({ id, b }) => useFereastraDeStergere(id, { blocaje: raspuns(b), impact: raspuns(impact) }),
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
      ({ id, b }) => useFereastraDeStergere(id, { blocaje: raspuns(b), impact: raspuns(impact) }),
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
          blocaje: raspuns([]),
          impact: raspuns(impact),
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
      useFereastraDeStergere(null, { blocaje: raspuns([]), impact: raspuns(impact) })
    );

    expect(result.current.blocaje).toBeUndefined();
    expect(result.current.blocat).toBe(false);
    expect(result.current.seCalculeaza).toBe(false);
  });

  it('lista goală de blocaje înseamnă „nu e blocat", nu „nu știm încă"', () => {
    const { result, rerender } = renderHook(
      ({ b }) =>
        useFereastraDeStergere('client-1', { blocaje: raspuns(b), impact: raspuns(impact) }),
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

describe('🟥 „n-am primit răspuns" nu se citeşte „nu e blocat"', () => {
  /**
   * ## Ce se vedea
   *
   * Fişa maşinii Ford Mustang Mach-E, buton „Şterge". Fereastra listează corect
   * patru piedici — o vânzare, un document, o comandă de service, două sarcini
   * — şi butonul roşu e stins.
   *
   * Măsurat în browser pe 22 aug 2026, cu cele două întrebări către bază făcute
   * să pice: lista de piedici DISPARE, lista cu ce se mai şterge DISPARE, iar
   * „Șterge definitiv" se APRINDE (`disabled: false`, citit din DOM).
   *
   * ## De ce
   *
   * Toate cele şase ferestre citeau doar `data` şi `isLoading`. Când întrebarea
   * nu se întoarce cu nimic, `data` e gol — iar „gol" era desenat drept „n-am
   * găsit nicio piedică". Absenţa unui răspuns citită ca răspuns negativ.
   *
   * ## Şi de ce NU `isError`
   *
   * Fiindcă prinde doar un sfert din problemă. Verificat în
   * `@tanstack/query-core` 5.83.0, instalat aici:
   *   · `isLoading = isPending && isFetching` (queryObserver.js:304)
   *   · fără reţea, starea e `fetchStatus: "paused"` (query.js:378) — care NU e
   *     „fetching"
   * Deci pe un laptop scos din priză: date goale, `isLoading` FALS, `isError`
   * FALS, niciun anunţ roşu. La fel şi când întrebarea e oprită din `enabled`.
   *
   * `data === undefined` le prinde pe toate.
   */
  const blocaje = [{ id: 'v1', label: '2 vânzări' }];

  it('întrebarea de blocaje picată stinge butonul', () => {
    /* Controlul negativ: schimbă `faraRaspuns` în hook pe `q.isError` şi proba
       asta cade — o întrebare oprită fără eroare n-are `isError`. */
    const { result } = renderHook(() =>
      useFereastraDeStergere('masina-1', { blocaje: faraRaspunsQ, impact: raspuns({ note: 0 }) })
    );

    expect(result.current.faraRaspuns).toBe(true);
    expect(result.current.blocat).toBe(false);
  });

  it('şi întrebarea de impact picată o stinge — acolo minciuna costă date', () => {
    /* Piedicile mai au o plasă: aceeaşi funcţie e chemată şi de declanşatorul
       din bază, deci ştergerea ar fi oprită oricum. Impactul NU are plasă —
       dacă nu ştim ce mai pleacă şi lăsăm butonul aprins, ştergerea chiar se
       întâmplă şi cascada se duce nevăzută. */
    const { result } = renderHook(() =>
      useFereastraDeStergere('masina-1', { blocaje: raspuns([]), impact: faraRaspunsQ })
    );

    expect(result.current.faraRaspuns).toBe(true);
  });

  it('„încă se calculează" NU e „fără răspuns" — altfel butonul ar muri la fiecare deschidere', () => {
    const { result } = renderHook(() =>
      useFereastraDeStergere('masina-1', { blocaje: inDrum, impact: inDrum })
    );

    expect(result.current.seCalculeaza).toBe(true);
    expect(result.current.faraRaspuns).toBe(false);
  });

  it('un răspuns GOL e tot un răspuns', () => {
    /* `null` din `queryFn` (comanda de service face asta) şi lista goală sunt
       răspunsuri adevărate: „am întrebat, nu e nimic". Doar `undefined` e
       „n-am aflat". */
    const { result } = renderHook(() =>
      useFereastraDeStergere('comanda-1', { blocaje: raspuns([]), impact: raspuns(null) })
    );

    expect(result.current.faraRaspuns).toBe(false);
    expect(result.current.blocat).toBe(false);
  });

  it('🟥 fereastra care NU întreabă de impact nu rămâne blocată pe veci', () => {
    /* Lead-ul: baza n-are `get_lead_delete_impact`. `impact: null` spune „nu
       întreb", nu „am întrebat şi n-am primit". Fără distincţia asta, butonul
       de ştergere a lead-ului ar fi fost mort pentru totdeauna. */
    const { result } = renderHook(() =>
      useFereastraDeStergere('lead-1', { blocaje: raspuns([]), impact: null })
    );

    expect(result.current.faraRaspuns).toBe(false);
  });

  it('🟥 îngheaţă şi „fără răspuns", ca textul să nu sară înapoi în timp ce fereastra dispare', () => {
    /* Radix ţine fereastra montată ~150 ms cât ţine animaţia. Live, la
       închidere `faraRaspuns` ar reveni pe fals şi textul liniştitor ar
       reapărea exact în clipa dispariţiei — bugul deja reparat o dată aici. */
    const { result, rerender } = renderHook(
      ({ id }) =>
        useFereastraDeStergere(id, { blocaje: faraRaspunsQ, impact: raspuns({ note: 0 }) }),
      { initialProps: { id: 'masina-1' as string | null } }
    );

    expect(result.current.faraRaspuns).toBe(true);
    rerender({ id: null });
    expect(result.current.faraRaspuns).toBe(true);
    // Butonul e mort oricum, din `seInchide` — care rămâne VIU.
    expect(result.current.seInchide).toBe(true);
  });

  it('„încearcă din nou" pune ÎNTREBĂRILE, nu copia îngheţată', () => {
    let cerute = 0;
    const q = { data: undefined, isLoading: false, refetch: () => ++cerute };
    const { result } = renderHook(() =>
      useFereastraDeStergere('masina-1', { blocaje: q, impact: q })
    );

    result.current.reintreaba();
    expect(cerute).toBe(2);
  });

  it('un blocaj găsit rămâne blocaj chiar dacă cealaltă întrebare a picat', () => {
    /* Piedicile se ARATĂ, nu se ascund sub „n-am putut întreba" — omul are
       dreptul la ce s-a aflat. Butonul e mort din amândouă motivele. */
    const { result } = renderHook(() =>
      useFereastraDeStergere('masina-1', { blocaje: raspuns(blocaje), impact: faraRaspunsQ })
    );

    expect(result.current.blocat).toBe(true);
    expect(result.current.faraRaspuns).toBe(true);
  });
});
