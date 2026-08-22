import { useTintaFerestrei } from '@/hooks/useTintaFerestrei';

/**
 * O întrebare pusă bazei, aşa cum o dă `useQuery` — dată ÎNTREAGĂ, nu
 * despachetată în „date" şi „se încarcă".
 *
 * 🟥 De ce întreagă: cât timp fiecare fereastră îşi despacheta singură
 * răspunsul, fiecare putea uita o stare. Şi au uitat-o toate şase: niciuna nu
 * se uita la ce se întâmplă când întrebarea NU primeşte răspuns.
 */
export interface IntrebareaFerestrei<T> {
  data: T | undefined;
  isLoading: boolean;
  refetch: () => unknown;
}

/** Ce arată fereastra de ștergere, înghețat cât timp ea dispare de pe ecran. */
export interface StareaFerestreiDeStergere<B, I> {
  /** Cine ține rândul. `undefined` = baza n-a răspuns încă. */
  blocaje: B[] | undefined;
  /** Ce pleacă odată cu rândul, dacă ștergerea chiar se poate. */
  impact: I | undefined;
  /** Baza încă socotește. */
  seCalculeaza: boolean;
  /** Există cel puțin un blocaj — deci ștergerea e oprită. */
  blocat: boolean;
  /**
   * Numele din titlu, înghețat la fel. Fără el, titlul facturii ajungea
   * „Factura  nu se poate șterge" — cu numărul căzut și două spații în loc.
   */
  eticheta: string | undefined;
  /**
   * Pe cine întreba fereastra — înghețat la fel ca restul. Trebuie oriunde
   * textul se compară cu ținta: fereastra facturii se uită dacă blocajul e
   * chiar factura, iar cu ținta plecată răspunsul devine „nu", adică opusul.
   */
  tintaAratata: string | null;
  /**
   * Ținta a plecat, dar fereastra e încă pe ecran (sau n-a fost deschisă
   * niciodată). Butonul roșu trebuie să fie mort în amândouă cazurile.
   */
  seInchide: boolean;
  /**
   * 🟥 O întrebare pusă bazei nu s-a întors cu niciun răspuns.
   *
   * Nu e acelaşi lucru cu „încă se calculează" şi nici cu „am întrebat şi nu e
   * nimic". E „nu ştiu" — iar fereastra nu are voie să spună „poţi şterge" din
   * „nu ştiu". Butonul roşu moare, iar textul o spune pe faţă.
   */
  faraRaspuns: boolean;
  /** Pune întrebările din nou. Pentru butonul „Încearcă din nou". */
  reintreaba: () => void;
}

/**
 * Ține fereastra de ștergere pe același text până dispare de tot.
 *
 * ## Ce se vedea
 *
 * 🟥 Măsurat în browser pe 17 aug 2026, pe clientul „Gabriela Munteanu", care
 * are 2 vânzări și o factură — deci ștergerea lui e OPRITĂ. Fereastra scria
 * corect „Nu poți șterge acest client. Există: 2 vânzări, 2 documente…", cu
 * butonul roșu stins. Apeși „Anulează" și, la 15 ms, cât fereastra încă e pe
 * ecran și încă primește clicuri:
 *
 *   - lista de blocaje a **dispărut**
 *   - butonul „Șterge definitiv" e **aprins**
 *
 * Adică fereastra, exact în clipa în care dispare, spune contrariul: „poți".
 *
 * Comparație: un semafor care, chiar când se stinge, mai clipește o dată pe
 * verde. Nimeni nu apucă să treacă, dar nu așa se face un semafor.
 *
 * ## De ce se întâmplă
 *
 * Tot ce se desenează se naște din ținta ferestrei (`customerId`, `carId`…).
 * La închidere ținta devine `null`, întrebările către bază se opresc, lista de
 * blocaje redevine „n-am întrebat" — iar „n-am întrebat" se citește pe ecran
 * ca „nu e blocat". Radix (biblioteca de ferestre) ține fereastra montată încă
 * vreo 150 ms, cât ține animația de dispariție, deci minciuna are timp să se
 * vadă.
 *
 * Aceeași formă în CINCI ferestre: client, mașină, vânzare, factură, comandă de
 * service. La factură era mai rău: acolo butonul roșu nici nu se **arată** când
 * factura are număr fiscal — și reapărea în timp ce fereastra se închidea.
 *
 * ## Ce face asta
 *
 * Îngheață ce era pe ecran în clipa închiderii și spune, separat, că fereastra
 * se închide. Regula rămâne cea de la [[useTintaFerestrei]]: **ce se desenează
 * are voie să supraviețuiască închiderii; ce se EXECUTĂ, nu.** De asta butonul
 * primește `seInchide` — ca să fie mort din prima milisecundă, indiferent ce
 * arată textul.
 *
 * ```tsx
 * const { blocaje, impact, seCalculeaza, blocat, eticheta, seInchide } =
 *   useFereastraDeStergere(customerId, {
 *     blocaje: blockersBruti, impact: impactBrut,
 *     seCalculeaza: isLoading, eticheta: customerLabel,
 *   });
 *
 * <AlertDialog open={!!customerId} …>          // deschis după ținta VIE
 *   <AlertDialogAction disabled={seInchide || isDeleting || blocat || seCalculeaza}
 *     onClick={() => { if (customerId && !blocat) onConfirm(customerId); }} />
 * ```
 */
export function useFereastraDeStergere<B, I>(
  tinta: string | null | undefined,
  vii: {
    /** Întrebarea „cine ține rândul pe loc" — se dă ÎNTREAGĂ, nu despachetată. */
    blocaje: IntrebareaFerestrei<B[]>;
    /**
     * Întrebarea „ce mai pleacă odată cu el". `null` = fereastra asta NU
     * întreabă. Trei stări, nu două: un răspuns, un „am întrebat şi nu e
     * nimic", şi un „drumul ăsta nu întreabă". Fără a treia, fereastra
     * lead-ului — care n-are funcţie de impact în bază — ar fi rămas cu
     * butonul mort pe veci.
     */
    impact: IntrebareaFerestrei<I> | null;
    /** Numele scris în titlu — „Gabriela Munteanu", „PKR-2026-0002". */
    eticheta?: string;
  }
): StareaFerestreiDeStergere<B, I> {
  const puse: IntrebareaFerestrei<unknown>[] = vii.impact
    ? [vii.blocaje, vii.impact]
    : [vii.blocaje];

  const seCalculeaza = puse.some((q) => q.isLoading);
  /* 🟥 „N-am răspuns" NU e „isError". Măsurat în `@tanstack/query-core` 5.83.0:
     `isLoading = isPending && isFetching` (queryObserver.js:304), iar fără
     reţea starea devine `fetchStatus: "paused"` (query.js:378) — care nu e
     „fetching". Deci pe un laptop scos din priză: `data` gol, `isLoading`
     FALS, `isError` FALS, niciun anunţ. Acelaşi lucru şi când întrebarea e
     oprită din `enabled` fiindcă un dealership_id încă se încarcă.
     `data === undefined` le prinde pe toate patru. */
  const faraRaspuns = puse.some((q) => q.data === undefined && !q.isLoading);

  // Cât timp ținta trăiește, starea e cea vie; în clipa în care pleacă, `null`
  // face `useTintaFerestrei` să dea înapoi ultima stare adevărată — adică exact
  // ce era pe ecran când omul a apăsat „Anulează".
  const viu = tinta
    ? {
        tinta,
        blocaje: vii.blocaje.data,
        impact: vii.impact ? vii.impact.data : undefined,
        seCalculeaza,
        faraRaspuns,
        eticheta: vii.eticheta,
      }
    : null;
  const inghetat = useTintaFerestrei(viu);

  const blocajeAratate = inghetat?.blocaje;

  return {
    blocaje: blocajeAratate,
    impact: inghetat?.impact,
    seCalculeaza: inghetat?.seCalculeaza ?? false,
    blocat: !!blocajeAratate && blocajeAratate.length > 0,
    // 🟥 Îngheţat, ca tot ce se DESENEAZĂ: live, textul ar sări înapoi la cel
    // liniştitor exact în cele ~150 ms cât Radix ţine fereastra pe ecran.
    faraRaspuns: inghetat?.faraRaspuns ?? false,
    eticheta: inghetat?.eticheta,
    tintaAratata: inghetat?.tinta ?? null,
    seInchide: !tinta,
    // Ce se EXECUTĂ rămâne pe întrebările VII, nu pe copia îngheţată.
    reintreaba: () => {
      for (const q of puse) q.refetch();
    },
  };
}
