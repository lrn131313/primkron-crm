/**
 * Cine scrie numele furnizorului pe o factură PRIMITĂ.
 *
 * # Ce se vedea
 *
 * Pe ecranul „Facturi primite", numele furnizorului nu era cel de pe factură.
 * Ecranul lua CUI-ul emitentului, îl căuta prin fişele de clienţi ale
 * dealerului şi, dacă găsea pe cineva, **acoperea** numele trimis de ANAF cu
 * cel din CRM. Numele adevărat apărea doar când nu găsea pe nimeni.
 *
 * # De ce e greşit
 *
 * Factura primită e un act venit din AFARA firmei. Nimeni nu-l rescrie.
 * Ownerul, 22 aug 2026: *„fix cum e primită de la ANAF, aşa rămâne. Nimic
 * altceva. De ce să schimbi ceva pe o factură primită?"*
 *
 * Comparaţie: primeşti o chitanţă de la magazin şi treci cu pixul peste
 * numele magazinului, ca să scrii cum îi zici tu. Chitanţa nu mai e a lor.
 *
 * Practic, numele din CRM se poate schimba sub tine (îndrepţi o fişă) sau
 * poate dispărea (ştergi clientul) — şi atunci acelaşi rând arată altfel de la
 * o lună la alta, deşi hârtia n-a mişcat.
 *
 * # De unde vine numele adevărat
 *
 * E deja în bază. Sincronizarea ANAF descarcă arhiva mesajului, o desface şi
 * citeşte denumirea legală din XML — `RegistrationName` (BT-27 din standardul
 * e-Factura), cu numele comercial `PartyName/Name` (BT-28) ca rezervă. Vezi
 * `supabase/functions/anaf-proxy/parsers.ts` → `citesteFacturaPrimita`. Se
 * scrie în `received_invoices.supplier_name`.
 *
 * Cât timp arhiva n-a fost desfăcută încă (se citesc 15 pe rulare, cronul trece
 * zilnic), avem doar CUI-ul emitentului din lista de mesaje. Atunci se arată
 * CUI-ul — nu o liniuţă, fiindcă liniuţa înseamnă „nu există", iar aici doar
 * încă n-am aflat.
 *
 * # Ce rămâne din potrivirea pe client
 *
 * Potrivirea pe CUI rămâne, dar ca LINK lângă CUI — te duce la fişa clientului
 * fără să atingă numele de pe act. Prefixul „RO" nu se normalizează: el spune
 * dacă firma e plătitoare de TVA, nu e o scăpare de formatare.
 */

/** Ce anume ştie o probă că are un rând de factură primită. */
export interface FacturaPrimitaCuFurnizor {
  /** Denumirea legală citită din XML-ul ANAF. `null` până se desface arhiva. */
  supplier_name: string | null;
  /** CUI-ul emitentului, din lista de mesaje ANAF. */
  sender_cui: string | null;
}

export interface NumeleFurnizorului {
  /** Ce scrie pe rând. */
  text: string;
  /**
   * Cum se citeşte:
   *   `nume`      — denumirea legală de pe factură;
   *   `cui`       — încă n-am desfăcut arhiva, arătăm CUI-ul emitentului;
   *   `date-lipsa`— n-avem nici numele, nici CUI-ul.
   */
  fel: 'nume' | 'cui' | 'date-lipsa';
}

export const FURNIZOR_NECUNOSCUT = 'date lipsă';

export function numeleFurnizorului(f: FacturaPrimitaCuFurnizor): NumeleFurnizorului {
  const nume = (f.supplier_name ?? '').trim();
  if (nume) return { text: nume, fel: 'nume' };

  const cui = (f.sender_cui ?? '').trim();
  if (cui) return { text: cui, fel: 'cui' };

  return { text: FURNIZOR_NECUNOSCUT, fel: 'date-lipsa' };
}
