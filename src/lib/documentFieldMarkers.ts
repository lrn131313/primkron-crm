/**
 * The vocabulary a generated document uses for data that isn't there
 * (2026-07-25). Three distinct meanings, three distinct marks — the point is
 * that a reader can tell them apart:
 *
 *   „Nu se aplică"  the car/party structurally cannot have this (a diesel has no
 *                   traction battery). A statement, not an omission.
 *   „________"      legally required, not in the CRM — printed as a blank to be
 *                   completed by hand at signing. ALSO the signal the
 *                   pre-generation gate looks for, so one constant drives both.
 *   „—"             everything else that resolved to nothing (freezeChips).
 *
 * Why the blank exists at all: composite chips like `customer.party_identity`
 * build the buyer block by joining segments and dropping the empty ones. A
 * missing CNP therefore VANISHED — the contract read „Ion Popescu, domiciliul:
 * …, telefon: …" and looked complete, while the party was legally unidentified.
 * Silence was the bug; a visible blank is the fix. Measured: the CNP is filled on
 * 49% of individuals, so roughly half of sale contracts were affected.
 *
 * The partner's own drafts use exactly this convention outside tables — label
 * kept, value empty („Cont IBAN: " for a PF buyer).
 */

export const NOT_APPLICABLE = 'Nu se aplică';

/**
 * Rândul-exemplu seedat sub „Pachet Beneficii incluse în preț", pe ofertă și pe
 * Anexa 1.
 *
 * Lista aia n-are sursă în CRM — beneficiile depind de mașină (garanția de
 * baterie e doar la electrice), așa că șablonul seedează un singur rând care
 * arată formatul, iar dealerul îl înlocuiește. Intenția era bună; forma era
 * „Lorem ipsum dolor sit amet.", care se tipărea ca atare. Măsurat la 28 iul:
 * 42 din 48 de anexe și 51 din 61 de oferte îl purtau, iar TREI oferte îl
 * înghețaseră deja la generare.
 *
 * Două schimbări, fiindcă una singură n-ajungea. Textul e acum o instrucțiune
 * în română: dacă tot scapă pe hârtie, clientul citește că dealerul a uitat să
 * completeze, nu un text latinesc care arată a aplicație stricată. Și e o
 * CONSTANTĂ, nu un literal, fiindcă poarta de pre-generare o caută — vezi
 * `collectEmptyChips`. Un exemplu pe care nimeni nu-l vede rămâne un exemplu;
 * unul semnalat înainte de generare devine o sarcină.
 */
export const EXEMPLU_DE_INLOCUIT = '«Înlocuiește cu beneficiile incluse în preț»';

/** Eticheta sub care poarta de pre-generare raportează exemplul necompletat. */
export const ETICHETA_EXEMPLU_DE_INLOCUIT =
  'Pachet Beneficii incluse în preț — rândul de exemplu nu a fost înlocuit';

/**
 * Eticheta chip-ului de beneficii — și, totodată, ce se tipărește cât timp
 * rubrica e goală.
 *
 * Un chip nerezolvat se redă ca „[etichetă]" (`VariableChip.tsx:35`), deci
 * textul ăsta ajunge pe hârtia agentului. De aceea e scris ca INSTRUCȚIUNE,
 * nu ca titlu: îi spune ce să enumere acolo.
 *
 * A înlocuit rândul-exemplu scris de aplicație (`EXEMPLU_DE_INLOCUIT`), la
 * cererea utilizatorului din 29 iulie 2026 — „nu punem noi placeholdere". Cele
 * două constante coexistă fiindcă documentele-ciornă create ÎNAINTE de
 * schimbare au vechiul text salvat în `body_json`; poarta de pre-generare
 * trebuie să-l vadă în continuare, altfel exact acele ciorne l-ar tipări în
 * tăcere.
 */
export const ETICHETA_BENEFICII = 'Beneficii incluse în preț — enumeră aici';

/** Underscores, not an empty string: a blank must be visible and writable on paper. */
export const FILL_IN_BLANK = '________';

/**
 * Rubrică dintr-un formular tipizat care nu se aplică părții de față.
 *
 * Formularele oficiale (ITL 054) au rubrici pereche pentru cele două feluri de
 * parte — „Subsemnatul(a)" pentru persoana fizică, „Subscrisa" pentru firmă — și
 * se completează doar cea care se potrivește. Cealaltă rămâne punctată, exact
 * cum e tipărită.
 *
 * De ce nu `—`: `freezeChips` îngheață un chip nerezolvat ca liniuță, iar
 * „Subscrisa — cu sediul în…" afirmă că nu știm denumirea firmei, când de fapt
 * cumpărătorul e o persoană fizică și rubrica n-are ce conține. De ce nu
 * `NOT_APPLICABLE`: „Nu se aplică" e o propoziție, potrivită într-o celulă de
 * tabel („Baterie: Nu se aplică"), nu în mijlocul unei fraze de formular.
 *
 * Nu e semnalat de poarta de pre-generare, deliberat: nu lipsește nimic.
 */
export const RUBRICA_NEAPLICABILA = '.....................';

/**
 * Aceeași idee, pentru căsuțele înguste — bloc, scară, etaj, apartament.
 *
 * Lungimea nu e cosmetică: pe formular fiecare rubrică are runul ei de puncte,
 * potrivit cu ce încape („bl. ....., sc. ......, et. ..., ap. ..."). Un run de
 * douăzeci de puncte la fiecare dintre cele patru ar umple rândul și ar face
 * adresa ilizibilă.
 */
export const RUBRICA_NEAPLICABILA_SCURTA = '.....';

/**
 * Labels of the segments left blank inside a composed value, e.g.
 * „Ion Popescu, CNP: ________, telefon: 07…" → ['CNP'].
 *
 * Derives the detail from the rendered text instead of duplicating the resolver's
 * knowledge of which segments exist — one source of truth.
 *
 * Works per segment — newline OR comma — rather than on a „label: ________"
 * pattern, because a blank is not always adjacent to its label: „C.I.: seria
 * ________ nr. ________" is ONE thing to fill in by hand, reported once as
 * „C.I.". Segments of a composed address („str. X, nr. 4, Oraș") carry no blank,
 * so they never appear. Newlines because `customer.party_identity` prints one
 * labelled line per field (the partner's layout); commas because other composed
 * values still join that way.
 *
 * BEST-EFFORT by design: naming the part is a nicety, so a segment whose label
 * can't be derived is skipped here — `hasFillInBlank` is what decides whether the
 * value counts as incomplete, and it never depends on this function succeeding.
 */
export function fillInBlankLabels(resolved: string): string[] {
  const labels: string[] = [];
  for (const segment of resolved.split(/[\n,]/)) {
    if (!segment.includes(FILL_IN_BLANK)) continue;
    const colon = segment.indexOf(':');
    const label = (
      colon > -1 ? segment.slice(0, colon) : segment.slice(0, segment.indexOf(FILL_IN_BLANK))
    ).trim();
    if (label && !labels.includes(label)) labels.push(label);
  }
  return labels;
}

/**
 * Whether a resolved value carries a hand-fill blank — i.e. it looks complete
 * (non-null) but isn't. This, not `fillInBlankLabels().length`, is what decides
 * incompleteness: the labels are a best-effort detail.
 */
export const hasFillInBlank = (resolved: string): boolean => resolved.includes(FILL_IN_BLANK);
