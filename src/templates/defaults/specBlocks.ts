import type { JSONContent } from '@tiptap/core';
import { ETICHETA_BENEFICII } from '@/lib/documentFieldMarkers';
import { bold, CERCULET, chip, italic, jp, li, p, stil, table, td, text, tr, ul } from './builders';

/**
 * Griul etichetelor din drafturile partenerului.
 *
 * Măsurat în Anexa 1 și în ofertă: cele 14 etichete ale tabelului mașinii
 * („MARCA", „MODEL", „RULAJ"…), titlul și rândul „Detalii Autoturism:" sunt
 * scrise cu **#404040** — 219 caractere, gri închis, nu negru. Noi le
 * scriam negru, deci eticheta cântărea la fel de mult ca valoarea de lângă ea
 * și tabelul își pierdea ierarhia.
 *
 * ⚠️ Nu confunda cu roșul (#EE0000) care acoperă 1852 din cele 2373 de
 * caractere ale draftului: acela nu e culoare, e felul în care partenerul și-a
 * însemnat câmpurile de completat — la noi chip-uri. Vezi `textStyleMark.ts`.
 */
const GRIUL_ETICHETELOR = '404040';

/** Eticheta obișnuită: gri. */
export const ETICHETA = stil({ culoare: GRIUL_ETICHETELOR });
/** Eticheta îngroșată: gri ȘI îngroșat — cum sunt cele 14 din tabelul mașinii. */
const etichetaTare = [...bold, ...ETICHETA];

/**
 * Body of `oferta` ONLY (from „Detalii Autoturism:" through the signature
 * block). Was shared verbatim with `anexa_spec` until 2026-06-16, when the
 * Anexă diverged (centered make/model, non-bold „Detalii" label, spacing,
 * list-price-only Preț Final, Data-before-parties order, seller-only
 * signature) and got its own inline body in anexaSpec.ts. The car-spec
 * table stays shared via `specTable()` above. Oferta keeps the FULL price
 * block (list price + Reducere + Valoare plată), correct for an offer.
 *
 * Source documents:
 *   docs/superpowers/specs/source-documents/Dragt_-_OFERTA_Client.txt
 *   docs/superpowers/specs/source-documents/Draft_-_Anexa_1_-_Specificatie.txt
 *
 * COMPLETE deviation log vs the source texts — nothing else differs:
 *   - diacritics normalized (sursele sunt fără diacritice)
 *   - unit absorption by the chip resolver: RULAJ „«78.000»« km»" →
 *     `car.mileage` (renders „X km"); CAP. CIL. „«0»« »«cmc»" →
 *     `car.engine_capacity` (renders „X cmc"); PUTERE „«325 »«CP»" →
 *     `car.horsepower` (renders „X CP"); Emisii CO2 „«0»" →
 *     `car.co2_emissions` (renders „X g/km" — the resolver ADDS the
 *     g/km unit the source omitted); price lines „21.900€" / „300€" /
 *     „21.600€" → `car.list_price` / `sale.discount` / `sale.sale_price`
 *     (formatContractPriceEUR renders „X €" — literal „€" dropped)
 *   - the example car data inside «…» (Tesla Model 3 values) → chips;
 *     the „Baterie" cell maps to the `car.battery` chip (cars column added
 *     2026-06-16); non-EV cars simply leave it empty
 *   - „Dotari (selectie) echipare – Model 3:" — „Model 3" is car data →
 *     `car.model` chip; the features themselves → `car.features` chip
 *   - the 5 «…» benefit lines are NOT seeded as real defaults — they are
 *     car-dependent (line 1 — battery + drive-unit warranty — is EV-only)
 *     so a fixed default would be wrong on most used cars. Din 29 iulie 2026
 *     acolo stă un CHIP (`contract.offer_benefits`), nu un rând-exemplu scris
 *     de noi: cât timp rubrica e goală se tipărește eticheta lui în paranteze
 *     drepte, deci se vede că e o rubrică negolită, nu o frază a dealerului.
 *   - hardcoded „Data: 18.05.2026" → `contract.signed_date` chip (data
 *     selectată la generare; mutată sub nume, deasupra semnăturii
 *     vânzătorului); signature row „HardTech Motors SRL" →
 *     `dealership.company_name` chip and the blank CUMPĂRĂTOR column →
 *     `customer.full_name` chip (plan 14a). Cele două ancore de semnătură
 *     se afișează stânga (vânzător) / dreapta (cumpărător).
 *   - presentation: section-intro lines AND the spec-table label cells
 *     bolded (docx formatting lost in the txt dump); spec table as a
 *     4-column Tiptap table mirroring the source's TABLE block; signature
 *     row as the shared `signatoryCols` borderless table (space-padding
 *     can't align proportional-font columns — user 2026-06-30)
 */
/**
 * `specTable()` — the 4-column car-spec table (MARCA/MODEL/… + chips). The
 * ONLY part still shared between `oferta` (via `specBlocks()` below) and
 * `anexa_spec` (which composes its own body inline in anexaSpec.ts as of
 * 2026-06-16). Kept DRY so the car chips can't drift between the two docs.
 * Unit absorption by the resolver: RULAJ→mileage („X km"); CAP.CIL→
 * engine_capacity („X cmc"); PUTERE→horsepower („X CP"); CO2→co2_emissions
 * („X g/km"); „Baterie"→car.battery (EVs).
 */
export const specTable = (): JSONContent =>
  table(
    tr(
      td(text('MARCA', etichetaTare)),
      td(chip('car', 'make', 'Marca')),
      td(text('An Fabricație', etichetaTare), text(':', ETICHETA)),
      td(chip('car', 'year_with_first_registration', 'An (prima înmatriculare)'))
    ),
    tr(
      td(text('MODEL', etichetaTare)),
      td(chip('car', 'model', 'Model')),
      td(text('RULAJ ', etichetaTare), text('(Certif.)', ETICHETA)),
      td(chip('car', 'mileage', 'Rulaj'))
    ),
    tr(
      td(text('CAP. CIL.', etichetaTare)),
      td(chip('car', 'engine_capacity', 'Capacitate cilindrică')),
      td(text('TRANSMISIE', etichetaTare), text(':', ETICHETA)),
      td(chip('car', 'transmission', 'Transmisie'))
    ),
    tr(
      td(text('COMBUSTIBIL', etichetaTare)),
      td(chip('car', 'fuel_type', 'Combustibil')),
      td(text('CAROSERIE', etichetaTare), text(':', ETICHETA)),
      td(chip('car', 'body_type', 'Caroserie'))
    ),
    tr(
      td(text('PUTERE ', etichetaTare), text('(Ansamblu)', ETICHETA)),
      td(chip('car', 'horsepower', 'Putere')),
      td(text('TRACȚIUNE', etichetaTare), text(':', ETICHETA)),
      td(chip('car', 'drivetrain', 'Tracțiune'))
    ),
    tr(
      td(text('Baterie', etichetaTare)),
      td(chip('car', 'battery', 'Baterie')),
      td(text('Emisii CO2:', etichetaTare)),
      td(chip('car', 'co2_emissions', 'Emisii CO2'))
    ),
    tr(
      td(text('Serie Șasiu: ', etichetaTare)),
      td(chip('car', 'vin', 'VIN')),
      td(text('Serie Motor:', etichetaTare)),
      td(chip('car', 'engine_serial', 'Serie motor'))
    )
  );

export const specBlocks = (): JSONContent[] => [
  jp(text('Detalii Autoturism:', ETICHETA)),
  specTable(),
  // Rândul gol dintre tabel și titlul rubricii — draft [p003].
  p(),
  jp(text('Pachet Beneficii incluse în preț:', bold)),
  // CHIP, nu text scris de noi (decizie utilizator, 29 iulie 2026: „putem pune
  // un chip gol cu placeholder care sa zica ce trebuie enumerat acolo").
  //
  // Înainte era un rând-exemplu în italic. Forma lui și mai veche — „Lorem
  // ipsum dolor sit amet." — se tipărea, măsurat pe 28 iulie 2026, pe 42 din
  // 48 de anexe și 51 din 61 de oferte, iar TREI oferte o înghețaseră deja la
  // generare, unde nu mai poate fi scoasă.
  //
  // Un chip nu poate păți asta: cât timp n-are ce afișa, arată eticheta lui în
  // paranteze drepte — se vede din prima că e o rubrică negolită, nu o frază a
  // dealerului. Sursa e `contracts.offer_benefits`, coloană care exista de la
  // început și pe care n-o citea nimeni.
  //
  // Nu seedăm valori: liniile depind de mașină (garanția de baterie e doar
  // pentru electrice), iar o promisiune tipărită automat e o promisiune făcută.
  // Semnul e cerculețul GOL, ca în draft. Dovedit, nu presupus: cu
  // `scripts/fidelitate/masoara-semnul-listei.py`, legând fiecare paragraf de
  // lista lui (`w:numId`) și de tiparul ei, oferta folosește TREI liste (5 + 2 +
  // 1 paragrafe) și toate trei au semnul „o" scris cu Courier New. Fără el,
  // bulinele ieșeau pline — semnul implicit al browserului, care e cel cerut de
  // acordul GDPR, nu de ofertă.
  ul(li(chip('contract', 'offer_benefits', ETICHETA_BENEFICII)), CERCULET),
  // Draftul NU lasă rând gol între ultima bulină de beneficii și titlul
  // „PRET FINAL…" [p009 → p010], nici între ultima bulină de preț și
  // „Dotari…" [p013 → p014]. Rândurile goale rămân EXACT unde le are draftul:
  // înainte de „Detalii" [p001], înainte de „Pachet Beneficii" [p003], înainte
  // de „Data" [p016] și înainte de semnături [p018].
  jp(text('PREȚ FINAL TRANZACȚIE & CONDIȚII PLATĂ:', bold)),
  // Exact cele TREI linii ale draftului [p013-p015], ca BULETE — acolo sunt
  // `ListParagraph,list`, la fel ca liniile de beneficii de mai sus. Complet
  // îngroșate (etichetă + valoare + sufix); valorile poartă `bold: true`
  // fiindcă resetul de chip din PDF forțează `font-weight: inherit`, deci
  // `<strong>`-ul din jur singur n-ar îngroșa cifra.
  //
  // Avans / Metodă de plată / Rest de plată AU EXISTAT aici între 2026-07-25 și
  // 2026-07-26, ca să acopere jumătatea „CONDIȚII PLATĂ" a titlului. Scoase la
  // cererea userului: niciunul nu apare în vreun draft din folder, iar titlul e
  // nemarcat, deci nu putem deduce din el ce vrea partenerul dedesubt.
  // Întrebarea i-a fost trimisă; dacă răspunde că le vrea, se repun de aici.
  ul(
    li(
      text('Preț Listă Autoturism: ', bold),
      chip('car', 'list_price', 'Preț de listă', { bold: true }),
      text(' (TVA inclus);', bold)
    ),
    li(
      text('Reducere comercială: ', bold),
      chip('sale', 'discount', 'Reducere', { bold: true }),
      text(' (TVA inclus);', bold)
    ),
    li(
      text('VALOARE PLATĂ (Pachet beneficii inclus): ', bold),
      chip('sale', 'sale_price', 'Preț', { bold: true }),
      // Regimul TVA e câmp, nu text: în draft [p015] TOT sufixul „(TVA inclus
      // deductibil);" e în zona galben+roșu, la fel ca la art. 4.1 din
      // contractul cadru. Betonat pe „deductibil", oferta afirma un drept de
      // deducere inexistent la mașinile în regim de marjă.
      text(' (', bold),
      chip('car', 'vat_regime', 'Regim TVA', { bold: true }),
      text(');', bold)
    ),
    // Tot cerculețul gol — în draft cele trei rânduri de preț sunt două liste
    // („Preț Listă" + „Reducere" într-una, „VALOARE PLATĂ" în alta), amândouă cu
    // semnul „o" în Courier New.
    CERCULET
  ),
  p(
    text('Dotări (selecție) echipare – ', bold),
    // Îngroșat: în draft [p014] TOATE rulele rândului, inclusiv „Model 3", au
    // `<w:b/>`. Chip-ul poartă `bold: true` fiindcă resetul de chip din PDF
    // forțează `font-weight: inherit` — n-are de unde moșteni îngroșarea.
    chip('car', 'model', 'Model', { bold: true }),
    text(':', bold)
  ),
  jp(chip('car', 'features', 'Dotări')),
  p(),
  // Data ABOVE the whole signature block (user 2026-06-27), from the selected
  // signed_date (not the current date). A blank line separates it from Dotări
  // and from the signatures.
  jp(text('Data: '), chip('contract', 'signed_date', 'Data semnării')),
  p(),
  signatoryCols({ boldLabels: false }),
];

/**
 * VÂNZĂTOR / CUMPĂRĂTOR labels + names as a BORDERLESS 2-column table (user
 * 2026-06-30). Space-padding can't align proportional-font columns (the
 * dealership name is wider than „VÂNZĂTOR:", so the customer name drifted out
 * from under „CUMPĂRĂTOR:"); the table aligns both columns perfectly at their
 * left edge, customer column at 50%. Authored tables render BORDERED in the
 * editor, preview AND PDF (user 2026-07-02); `class: 'signatory-cols'` is the
 * explicit borderless exception on every surface (editor className override,
 * index.css preview rule, template-engine PDF rule) so this block reads as
 * plain aligned columns, no visible grid.
 *
 * `boldNames` bolds the two name chips — the CVC cadru draft prints the
 * signatory names bold; the oferta draft doesn't. `labels` overrides the
 * column headers (PVR uses „Furnizor:"/„Cumpărător:"); `names` swaps the
 * two name CELLS entirely (test_drive signs agent + signatory, not
 * dealership + full_name — pass ready-made chips incl. their own `bold`;
 * `boldNames` is ignored when `names` is given). Defaults unchanged so
 * existing templates stay byte-identical.
 */
export const signatoryCols = (opts?: {
  /**
   * Îngroașă etichetele „VÂNZĂTOR:" / „CUMPĂRĂTOR:". Implicit DA, fiindcă așa
   * sunt în Contractul Cadru și în formularul național; în ofertă, în anexă și
   * în procesul-verbal rulele n-au `w:b`, deci acelea trec `false`.
   */
  boldLabels?: boolean;
  boldNames?: boolean;
  labels?: [string, string];
  names?: [JSONContent, JSONContent];
}): JSONContent => {
  const [sellerLabel, buyerLabel] = opts?.labels ?? ['VÂNZĂTOR:', 'CUMPĂRĂTOR:'];
  // `=== false`, nu `?? true`: cine nu cere nimic primește exact ce primea și
  // înainte (`text(eticheta, bold)`), deci celelalte șabloane ies neatinse.
  const marcajEticheta = opts?.boldLabels === false ? undefined : bold;
  const [sellerName, buyerName] = opts?.names ?? [
    chip('dealership', 'company_name', 'Firma', { bold: opts?.boldNames }),
    // `party_signature`, nu `full_name`: la o firmă, `full_name` scria doar
    // denumirea, iar de pe hârtie lipseau CUI-ul și omul care semnează. La o
    // persoană fizică cele două întorc exact același lucru, deci documentele
    // pentru persoane fizice rămân neschimbate.
    chip('customer', 'party_signature', 'Parte + semnatar', { bold: opts?.boldNames }),
  ];
  return {
    type: 'table',
    attrs: { class: 'signatory-cols' },
    content: [
      tr(td(text(sellerLabel, marcajEticheta)), td(text(buyerLabel, marcajEticheta))),
      tr(td(sellerName), td(buyerName)),
    ],
  };
};
