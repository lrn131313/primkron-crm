import { useTintaFerestrei } from '@/hooks/useTintaFerestrei';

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
    blocaje: B[] | undefined;
    impact: I | undefined;
    seCalculeaza: boolean;
    /** Numele scris în titlu — „Gabriela Munteanu", „PKR-2026-0002". */
    eticheta?: string;
  }
): StareaFerestreiDeStergere<B, I> {
  // Cât timp ținta trăiește, starea e cea vie; în clipa în care pleacă, `null`
  // face `useTintaFerestrei` să dea înapoi ultima stare adevărată — adică exact
  // ce era pe ecran când omul a apăsat „Anulează".
  const viu = tinta ? { tinta, ...vii } : null;
  const inghetat = useTintaFerestrei(viu);

  const blocajeAratate = inghetat?.blocaje;

  return {
    blocaje: blocajeAratate,
    impact: inghetat?.impact,
    seCalculeaza: inghetat?.seCalculeaza ?? false,
    blocat: !!blocajeAratate && blocajeAratate.length > 0,
    eticheta: inghetat?.eticheta,
    tintaAratata: inghetat?.tinta ?? null,
    seInchide: !tinta,
  };
}
