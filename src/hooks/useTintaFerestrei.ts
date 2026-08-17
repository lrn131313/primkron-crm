import { useRef } from 'react';

/**
 * Ţine minte pe cine întreba fereastra, cât timp fereastra mai e pe ecran.
 *
 * ## Ce se vedea
 *
 * 🟥 Măsurat în browser pe 17 aug 2026, pe `/documente`: apeşi „Şterge" pe un
 * contract SEMNAT, apare fereastra care-ţi explică de ce nu se aruncă un
 * contract semnat, apeşi „Închide" — şi pentru o clipă, în locul ei, apare
 * „**Şterge documentul ?**", fără număr, cu butonul roşu viu.
 *
 * Adică fereastra, în timp ce dispare, îşi schimbă textul în opusul lui.
 *
 * ## De ce
 *
 * Ferestrele astea se deschid aşa: `open={!!tinta}`, şi se închid aşa:
 * `setTinta(null)`. Dar Radix (biblioteca de ferestre) ţine fereastra montată
 * încă vreo 150 de milisecunde, cât ţine animaţia de dispariţie. În
 * milisecundele alea ţinta e deja `null`, deci:
 *
 *   * numărul documentului se desenează gol → „Ştergi documentul ?"
 *   * `tintaESemnata` devine `false` → fereastra trece pe varianta de ŞTERGERE
 *
 * Comparaţie: e ca un afiş care, în timp ce cade de pe perete, îşi schimbă
 * textul în contrariul lui. Nimeni nu apucă să-l citească bine, dar toată lumea
 * vede că a clipit ceva roşu.
 *
 * ## Ce face asta
 *
 * Ţine minte ultima ţintă adevărată. Fereastra se DESCHIDE tot după ţinta vie
 * (`!!tinta`), dar se DESENEAZĂ după ultima ţintă adevărată — deci textul rămâne
 * acelaşi până dispare de tot.
 *
 * ```tsx
 * const [tintaVie, setTintaVie] = useState<Contract | null>(null);
 * const tinta = useTintaFerestrei(tintaVie);
 * // deschis dupa tintaVie, desenat dupa tinta
 * <AlertDialog open={!!tintaVie} onOpenChange={() => setTintaVie(null)}>
 *   Ştergi documentul <strong>{tinta?.contract_number}</strong>?
 * ```
 *
 * ⚠️ Butoanele rămân pe ţinta VIE (`tintaVie`), nu pe asta. Ce se desenează are
 * voie să supravieţuiască închiderii; ce se EXECUTĂ, nu.
 */
export function useTintaFerestrei<T>(tinta: T | null | undefined): T | null {
  // Scrisul în `ref` la desenare e sigur aici fiindcă e idempotent: aceeaşi
  // valoare scrisă de două ori (StrictMode desenează de două ori) dă acelaşi
  // rezultat, şi nu se uită nimeni altcineva la el.
  const ultima = useRef<T | null>(null);
  if (tinta != null) ultima.current = tinta;
  return tinta ?? ultima.current;
}
