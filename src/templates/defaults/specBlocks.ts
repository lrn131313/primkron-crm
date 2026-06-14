import type { JSONContent } from '@tiptap/core';
import { bold, chip, li, p, table, td, text, tr, ul } from './builders';

/**
 * Shared body of `oferta` and `anexa_spec` (plan Task 14a/14b — the two
 * source documents are IDENTICAL from „Detalii Autoturism:" through the
 * signature block; DRY'd here so the legal wording cannot drift between
 * them).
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
 *     the „Baterie" cell has no car column → static dotted editable text
 *   - „Dotari (selectie) echipare – Model 3:" — „Model 3" is car data →
 *     `car.model` chip; the features themselves → `car.features` chip
 *   - the 5 «…» benefit lines are seeded verbatim as EDITABLE static
 *     bullet text (plan 14a: partner's standard lines, dealer-adjustable)
 *   - hardcoded „Data: 18.05.2026" → `contract.signed_date` chip (data
 *     selectată la generare; mutată sub nume, deasupra semnăturii
 *     vânzătorului); signature row „HardTech Motors SRL" →
 *     `dealership.company_name` chip and the blank CUMPĂRĂTOR column →
 *     `customer.full_name` chip (plan 14a). Cele două ancore de semnătură
 *     se afișează stânga (vânzător) / dreapta (cumpărător).
 *   - presentation: section-intro lines bolded (docx formatting lost in
 *     the txt dump); benefits as bulletList; spec table as a 4-column
 *     Tiptap table mirroring the source's TABLE block; signature row as
 *     literal-space columns (pre-wrap PDF convention, like pvr)
 */
export const specBlocks = (): JSONContent[] => [
  p(text('Detalii Autoturism:', bold)),
  table(
    tr(
      td(text('MARCA')),
      td(chip('car', 'make', 'Marca')),
      td(text('An Fabricație:')),
      td(chip('car', 'year_with_first_registration', 'An (prima înmatriculare)'))
    ),
    tr(
      td(text('MODEL')),
      td(chip('car', 'model', 'Model')),
      td(text('RULAJ (Certif.)')),
      td(chip('car', 'mileage', 'Rulaj'))
    ),
    tr(
      td(text('CAP. CIL.')),
      td(chip('car', 'engine_capacity', 'Capacitate cilindrică')),
      td(text('TRANSMISIE:')),
      td(chip('car', 'transmission', 'Transmisie'))
    ),
    tr(
      td(text('COMBUSTIBIL')),
      td(chip('car', 'fuel_type', 'Combustibil')),
      td(text('CAROSERIE:')),
      td(chip('car', 'body_type', 'Caroserie'))
    ),
    tr(
      td(text('PUTERE (Ansamblu)')),
      td(chip('car', 'horsepower', 'Putere')),
      td(text('TRACȚIUNE:')),
      td(chip('car', 'drivetrain', 'Tracțiune'))
    ),
    tr(
      td(text('Baterie')),
      td(text('................................')),
      td(text('Emisii CO2:')),
      td(chip('car', 'co2_emissions', 'Emisii CO2'))
    ),
    tr(
      td(text('Serie Șasiu:')),
      td(chip('car', 'vin', 'VIN')),
      td(text('Serie Motor:')),
      td(chip('car', 'engine_serial', 'Serie motor'))
    )
  ),
  p(text('Pachet Beneficii incluse în preț:', bold)),
  ul(
    li(
      text(
        '8 ani de la Data Debut Garanție - Baterie + drive unit pentru Standard Range sau 192.000km;'
      )
    ),
    li(text('12 Luni sau 20.000 km. – Garanție vehicul de bază;')),
    li(text('Carte Identitate Vehicul & Certificat de Autenticitate incluse în preț;')),
    li(text('Numere Provizorii & RCA – Incluse în preț;')),
    li(text('Detailing interior extins;'))
  ),
  p(text('PREȚ FINAL TRANZACȚIE & CONDIȚII PLATĂ:', bold)),
  p(
    text('Preț Listă Autoturism: '),
    chip('car', 'list_price', 'Preț de listă'),
    text(' (TVA inclus);')
  ),
  p(text('Reducere comercială: '), chip('sale', 'discount', 'Reducere'), text(' (TVA inclus);')),
  p(
    text('VALOARE PLATĂ (Pachet beneficii inclus): '),
    chip('sale', 'sale_price', 'Preț'),
    text(' (TVA inclus deductibil);')
  ),
  p(text('Dotări (selecție) echipare – ', bold), chip('car', 'model', 'Model'), text(':', bold)),
  p(chip('car', 'features', 'Dotări')),
  p(
    text('VÂNZĂTOR:', bold),
    text('                                                                              '),
    text('CUMPĂRĂTOR:', bold)
  ),
  p(
    chip('dealership', 'company_name', 'Firma'),
    text('                                                           '),
    chip('customer', 'full_name', 'Nume client')
  ),
  // Data deasupra câmpului de semnătură al vânzătorului (coloana stângă),
  // din data selectată la generare (signed_date), nu data curentă.
  p(text('Data: '), chip('contract', 'signed_date', 'Data semnării')),
  { type: 'signatureAnchor', attrs: { signer: 'dealer' } },
  { type: 'signatureAnchor', attrs: { signer: 'customer' } },
];
