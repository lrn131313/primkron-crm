import type { JSONContent } from '@tiptap/core';

/**
 * Tiny builders for authoring default-template Tiptap bodies in TS.
 * Shared by all 7 templates (Tasks 13–14) — keep them dumb: no layout
 * logic, just node-shape sugar so the legal text stays readable.
 */

type Marks = NonNullable<JSONContent['marks']>;

/**
 * A `contractVariable` chip. `(sourceTable, sourceField)` MUST exist in
 * CHIP_CATALOG (`documentVariablesContext.tsx`) — enforced by
 * `__tests__/defaults.test.ts`. `frozenText` is intentionally omitted:
 * the node attribute defaults to null (live resolution).
 */
export const chip = (
  sourceTable: string,
  sourceField: string,
  label: string,
  opts?: { bold?: boolean; semne?: Marks }
): JSONContent => ({
  type: 'contractVariable',
  attrs: { sourceTable, sourceField, label, ...(opts?.bold ? { bold: true } : {}) },
  ...(opts?.semne ? { marks: opts.semne } : {}),
});

/** A paragraph node. */
export const p = (...content: JSONContent[]): JSONContent => ({ type: 'paragraph', content });

/** A text node, with optional marks (see `bold`). */
export const text = (t: string, marks?: Marks): JSONContent => ({
  type: 'text',
  text: t,
  ...(marks ? { marks } : {}),
});

/** Mark set for bold text: `text('Între:', bold)`. */
export const bold: Marks = [{ type: 'bold' }];

/**
 * Mărimea, culoarea, fontul sau înălțimea unei bucăți de text.
 *
 * Se COMBINĂ cu celelalte semne prin alăturare, fiindcă toate sunt semne pe
 * aceeași bucată: `text('Marca:', [...bold, ...stil({ pt: 9 })])`.
 *
 * @param cum `pt` = mărimea în puncte tipografice; `culoare` = scrisă ca în
 *   draft, fără diez; `font` = numele familiei; `ridicat` = exponent.
 *
 * ⚠️ **Roșul din drafturi nu se transcrie.** În Anexa 1, 1852 din 2373 de
 * caractere sunt roșii — dar roșul e felul în care partenerul și-a însemnat
 * câmpurile de completat, nu o alegere de design. Locurile alea sunt chip-uri
 * la noi. Vezi `textStyleMark.ts`.
 */
export const stil = (cum: {
  pt?: number;
  culoare?: string;
  font?: string;
  ridicat?: true;
}): Marks => [
  {
    type: 'textStyle',
    attrs: {
      ...(cum.pt !== undefined ? { fontSize: `${cum.pt}pt` } : {}),
      ...(cum.culoare !== undefined ? { color: `#${cum.culoare}` } : {}),
      ...(cum.font !== undefined ? { fontFamily: cum.font } : {}),
      ...(cum.ridicat ? { verticalAlign: 'super' } : {}),
    },
  },
];

/** Mark set for italic text: `text('placeholder', italic)`. */
export const italic: Marks = [{ type: 'italic' }];

/**
 * Mark set for bold + underlined text — the partner drafts underline every
 * chapter subtitle („Prevederi Inițiale:" etc.); StarterKit v3 bundles the
 * Underline extension, serialized to `<u>` by generateHTML.
 */
export const boldUnderline: Marks = [{ type: 'bold' }, { type: 'underline' }];

/**
 * Adresa de internet: **albastru #0000FF, subliniat**.
 *
 * # Cum s-a măsurat
 *
 * În acordul GDPR, rula „www.hardtech.ro" nu-și scrie nicio culoare — o ia din
 * stilul de caracter `Hyperlink`, care în `word/styles.xml` are `color=0000FF` și
 * `u=single`. O căutare care se uită doar la rulă (`w:rPr/w:color`) raportează
 * „zero rule albastre" și ratează tot — a treia dată în aceeași zi când stratul
 * de stiluri păcălește o măsurătoare.
 *
 * Albastrul ăsta E stil adevărat, nu marcaj de câmp: roșul și galbenul din
 * drafturi însemnează „aici se completează" și devin chip-uri la noi, dar un
 * link e albastru și subliniat în orice document tipărit.
 *
 * Se pune pe CHIP, fiindcă adresa e o valoare adusă din datele dealerului. Merge
 * pentru că foaia tipărită scrie `color: inherit` pe chip-uri: culoarea
 * ambalajului ajunge la text, iar sublinierea se moștenește oricum.
 */
export const LINK_ALBASTRU: Marks = [{ type: 'underline' }, ...stil({ culoare: '0000FF' })];

/**
 * Îngroșat ȘI înclinat. Îl cere „Conform cu originalul" de pe formularul ITL
 * 054 și punctul din „Cap. IX." al contractului cadru.
 */
export const boldItalic: Marks = [{ type: 'bold' }, { type: 'italic' }];

/**
 * Rând rupt ÎN INTERIORUL unui paragraf — nu un paragraf nou.
 *
 * Titlurile drafturilor stau pe două rânduri, dar sunt UN singur paragraf.
 * Diferența se vede: două paragrafe lasă între ele o gaură de ~0,8em, un rând
 * rupt nu lasă nimic.
 *
 * ⚠️ De ce NU se scrie cu „\n": măsurat, în PDF „\n" rupe rândul
 * (`white-space: pre-wrap`), dar în fereastra de previzualizare din aplicație
 * se strânge la un spațiu. Adică agentul ar vedea pe ecran altceva decât iese
 * la imprimantă — și tocmai pe titlul documentului. `<br>` se rupe în amândouă.
 */
export const br = (): JSONContent => ({ type: 'hardBreak' });

/**
 * Listă NUMEROTATĂ.
 *
 * # De ce n-a existat până acum, deși se vedea lipsa
 *
 * Acordul GDPR are pe hârtia partenerului unsprezece capitole numerotate
 * „1." … „11.", iar scopurile prelucrării sunt „a)" … „k)". În CRM nu era
 * niciun număr, nicăieri. Cauza n-a fost o decizie, ci o cărămidă lipsă:
 * `ul` (lista cu buline) exista, sora ei numerotată nu.
 *
 * Nodul `orderedList` era acolo tot timpul — StarterKit îl aduce, iar
 * `editorExtensions.ts` nu-l oprește; bara de unelte a editorului chiar are
 * butonul (`DocumentEditor.tsx:484`). Lipsea doar felul de a-l scrie dintr-un
 * șablon.
 *
 * @param start numărul de la care pornește. Draftul are unsprezece liste
 *   separate de câte un element, fiecare pornită de la numărul ei — pentru că
 *   între capitole stă textul lor.
 * @param fel `undefined` pentru cifre cu PUNCT („1." — capitolele acordului
 *   GDPR), `'a'` pentru litere cu paranteză („a)" — lista scopurilor),
 *   `'1'` pentru cifre cu PARANTEZĂ („1)" — notele formularului ITL 054, care
 *   pe deasupra ies cu prima linie în afară).
 *   ⚠️ Nici litera, nici cifra nu ies din browser cu paranteză: browserul pune
 *   punct. Paranteza o dă o regulă de stil, nu nodul — vezi `template-engine.ts`
 *   și `index.css`, care trebuie ținute la fel.
 */
export const ol = (
  start: number,
  fel: 'a' | '1' | undefined,
  ...items: JSONContent[]
): JSONContent => ({
  type: 'orderedList',
  attrs: { start, ...(fel ? { type: fel } : {}) },
  content: items,
});

/**
 * Element de listă JUSTIFICAT (aliniat pe ambele margini).
 *
 * `li` obișnuit betonează paragraful simplu, deci nicio listă din niciun
 * șablon nu se putea justifica. Draftul justifică toate rândurile de listă;
 * se vede doar pe cele care se rup pe două rânduri — în GDPR sunt cel puțin
 * patru, toate în lista scopurilor.
 */
export const liJ = (...inline: JSONContent[]): JSONContent => ({
  type: 'listItem',
  content: [jp(...inline)],
});

/** A heading node — editor restricts levels to 1–3 (`editorExtensions`). */
export const h = (level: 1 | 2 | 3, ...content: JSONContent[]): JSONContent => ({
  type: 'heading',
  attrs: { level },
  content,
});

/**
 * Sets paragraph/heading alignment (the `textAlign` attr added by the
 * TextAlign extension). The partner drafts center every title; wrap the
 * node: `center(h(1, text('…')))`. Merges with existing attrs.
 */
export const align = (value: 'center' | 'right' | 'justify', node: JSONContent): JSONContent => ({
  ...node,
  attrs: { ...node.attrs, textAlign: value },
});

/** Shorthand for `align('center', node)`. */
export const center = (node: JSONContent): JSONContent => align('center', node);

/**
 * Justified prose paragraph — the partner drafts justify every clause
 * block, so this is the body-text default for contract templates
 * (pattern set by the cvc_cadru pass, 2026-07-02).
 */
export const jp = (...content: JSONContent[]): JSONContent => align('justify', p(...content));

/**
 * Aliniat — indentează prima linie a paragrafului.
 *
 * Regula din draftul partenerului, măsurată în OOXML (`w:ind w:firstLine="720"`):
 * proza NEnumerotată începe retrasă, clauzele numerotate (3.1, 4.1, …) încep de
 * la marginea din stânga. De aceea e un ajutor separat, nu parte din `jp` —
 * majoritatea paragrafelor justificate NU poartă aliniat.
 *
 * @param cat cât de mult, scris ca în CSS. Implicit 1,27 cm, cât are contractul
 *   cadru. Procesul-verbal cere însă **0,635 cm**, exact jumătate — cu valoarea
 *   bătută în cuie, ultimele lui patru rânduri ieșeau lipite de margine.
 */
export const indent = (node: JSONContent, cat?: string): JSONContent => ({
  ...node,
  attrs: { ...node.attrs, firstLineIndent: cat ?? true },
});

/**
 * Ritmul unui paragraf — cât spațiu are deasupra, dedesubt și între rânduri.
 *
 * Se scrie DOAR unde documentul își rupe propria rețetă. Măsurat: acordul GDPR
 * o rupe de șase ori (59 din 110 paragrafe stau strânse la 1,8pt cu interlinie
 * 1,0), iar formularul național n-are niciun spațiu, pe 97 din 101.
 *
 * ⚠️ `dupa: 0` e altceva decât nescris: zero se tipărește și șterge spațiul de
 * bază, nescris înseamnă „lasă cum e".
 */
export const ritm = (
  cum: { inainte?: number; dupa?: number; interlinie?: number; stanga?: number; pt?: number },
  node: JSONContent
): JSONContent => ({
  ...node,
  attrs: {
    ...node.attrs,
    ...(cum.inainte !== undefined ? { spaceBefore: cum.inainte } : {}),
    ...(cum.dupa !== undefined ? { spaceAfter: cum.dupa } : {}),
    ...(cum.interlinie !== undefined ? { lineHeight: cum.interlinie } : {}),
    ...(cum.stanga !== undefined ? { indentLeft: cum.stanga } : {}),
    ...(cum.pt !== undefined ? { fontSize: cum.pt } : {}),
  },
});

/** Mărimea literei pentru TOT paragraful — prescurtare pentru `ritm({ pt }, …)`. */
export const marime = (pt: number, node: JSONContent): JSONContent => ritm({ pt }, node);

/** Paragraf de proză justificat ȘI cu aliniat — combinația cea mai frecventă. */
export const ijp = (...content: JSONContent[]): JSONContent => indent(jp(...content));

/** A listItem wrapping its inline content in a single paragraph. */
export const li = (...inline: JSONContent[]): JSONContent => ({
  type: 'listItem',
  content: [p(...inline)],
});

/**
 * Semnul cerut de Anexa 1 și de procesul-verbal: **cerculețul gol**.
 *
 * Măsurat în `numbering.xml`: semnul lor e litera „o" scrisă cu Courier New,
 * care se desenează ca un cerc mic neumplut. Acordul GDPR are, în schimb,
 * bulina PLINĂ (`\uf0b7` din fontul Symbol) — deci semnul se scrie pe lista
 * care îl cere, nu o dată pentru toată aplicația.
 */
export const CERCULET = 'circle';

/**
 * A bulletList of `li(...)` items.
 *
 * @param semn opțional: `CERCULET` pentru cerculețul gol. Nescris = bulina
 *   plină, cea implicită a browserului și cea cerută de acordul GDPR.
 */
export const ul = (...items: [...JSONContent[], string] | JSONContent[]): JSONContent => {
  const ultimul = items.at(-1);
  const semn = typeof ultimul === 'string' ? ultimul : null;
  const randuri = (semn === null ? items : items.slice(0, -1)) as JSONContent[];
  return {
    type: 'bulletList',
    ...(semn ? { attrs: { listStyle: semn } } : {}),
    content: randuri,
  };
};

/** A tableCell wrapping its inline content in a single paragraph. */
export const td = (...inline: JSONContent[]): JSONContent => ({
  type: 'tableCell',
  content: [p(...inline)],
});

/** A tableRow of `td(...)` cells. */
export const tr = (...cells: JSONContent[]): JSONContent => ({
  type: 'tableRow',
  content: cells,
});

/** A table of `tr(...)` rows (resizable off — see `editorExtensions`). */
export const table = (...rows: JSONContent[]): JSONContent => ({
  type: 'table',
  content: rows,
});
