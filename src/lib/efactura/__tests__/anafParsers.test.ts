import { describe, expect, it } from 'vitest';
import {
  alegeFacturaDinArhiva,
  citesteFacturaPrimita,
  citesteRaspunsulAnaf,
  momentulAnaf,
} from '../../../../supabase/functions/anaf-proxy/parsers.ts';

/**
 * Proba cititorilor de răspunsuri ANAF — fără ANAF.
 *
 * ## De ce există fişierul ăsta
 *
 * Ca să trimitem o factură adevărată ne trebuie certificatul dealerului şi
 * legătura cu ANAF. Dar *citirea* răspunsului nu are nevoie de nimic: intră un
 * text, iese un obiect. E ca proba unui traducător — nu-ţi trebuie vorbitorul
 * de faţă ca să verifici dacă traduce corect o propoziţie scrisă pe hârtie.
 *
 * Toate formele de mai jos sunt cele documentate de ANAF, plus cazurile urâte
 * care au picat la probele de mână din 6 august 2026.
 *
 * 🟥 Jumătate din teste sunt **controale negative**: stricăm înadins ceva şi
 * verificăm că alarma chiar sună. Un cititor care spune „e bine" la orice nu
 * păzeşte nimic.
 */

describe('citesteRaspunsulAnaf — răspunsul e XML, nu JSON', () => {
  it('citeşte confirmarea de la /upload', () => {
    const r = citesteRaspunsulAnaf(
      '<?xml version="1.0" encoding="UTF-8"?><header xmlns="mfp:anaf:dgti:spv:respUploadFisier:v1" dateResponse="202608061430" ExecutionStatus="0" index_incarcare="5024331779"/>'
    );

    expect(r.index_incarcare).toBe('5024331779');
    expect(r.dateResponse).toBe('202608061430');
    expect(r.ExecutionStatus).toBe('0');
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('citeşte starea „ok" de la /stareMesaj, cu id-ul de descărcare', () => {
    const r = citesteRaspunsulAnaf(
      '<header xmlns="mfp:anaf:dgti:efactura:stareMesajFactura:v1" stare="ok" id_descarcare="1234567890"/>'
    );

    expect(r.stare).toBe('ok');
    expect(r.id_descarcare).toBe('1234567890');
    expect(r.ok).toBe(true);
  });

  it('adună toate motivele de respingere, nu doar primul', () => {
    const r = citesteRaspunsulAnaf(
      `<header ExecutionStatus="1">
         <Errors errorMessage="[BR-RO-010]-Elementul cbc:CompanyID trebuie sa fie completat"/>
         <Errors errorMessage="[BR-CL-23]-Codul unitatii de masura nu este valid"/>
       </header>`
    );

    expect(r.errors).toHaveLength(2);
    expect(r.errors[0]).toContain('BR-RO-010');
    expect(r.errors[1]).toContain('BR-CL-23');
    expect(r.ok).toBe(false);
  });

  it('🟥 control negativ: „ExecutionStatus=0" cu erori tot înseamnă respins', () => {
    /* ANAF a folosit acelaşi „0" şi pe răspunsuri care conţineau erori. Cine se
       ia după status ar marca factura ca trimisă. */
    const r = citesteRaspunsulAnaf(
      '<header ExecutionStatus="0"><Errors errorMessage="[BR-16]-O factura trebuie sa aiba cel putin o linie"/></header>'
    );

    expect(r.ExecutionStatus).toBe('0');
    expect(r.ok).toBe(false);
  });

  it('🟥 control negativ: un „502 Bad Gateway" NU e o trimitere reuşită', () => {
    /* Cauza reală a regulii `ok`: fără dovadă pozitivă, orice pagină de eroare
       de la un proxy căzut ieşea „ok" şi factura se marca trimisă fără să fi
       plecat nicăieri. Tăcerea nu e confirmare. */
    const r = citesteRaspunsulAnaf('<html><body><h1>502 Bad Gateway</h1></body></html>');

    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(false);
    expect(r.index_incarcare).toBeNull();
  });

  it('🟥 control negativ: răspuns gol înseamnă tot „nu ştiu", nu „e bine"', () => {
    expect(citesteRaspunsulAnaf('').ok).toBe(false);
    expect(citesteRaspunsulAnaf('   ').ok).toBe(false);
  });

  it('descifrează ghilimelele scrise ca entităţi în mesajul de eroare', () => {
    const r = citesteRaspunsulAnaf(
      '<header><Errors errorMessage="Valoarea &quot;ABC&quot; &lt; 0 &amp; invalida"/></header>'
    );

    expect(r.errors[0]).toBe('Valoarea "ABC" < 0 & invalida');
  });

  it('păstrează răspunsul brut, tăiat la 2000 de semne', () => {
    const lung = `<header stare="ok"/>${'x'.repeat(5000)}`;
    expect(citesteRaspunsulAnaf(lung).raw).toHaveLength(2000);
  });
});

describe('momentulAnaf — data lipită pe care Postgres o refuză', () => {
  it('desface „202607261030" în ora României', () => {
    expect(momentulAnaf('202607261030')).toBe('2026-07-26 10:30:00 Europe/Bucharest');
  });

  it('lasă Postgres să decidă ora de vară, în loc să scrie un decalaj fix', () => {
    /* Cu „+02:00" scris de mână, facturile de dimineaţă din iarnă ar sări cu o
       zi. Numele zonei ştie singur când se mută ceasul. */
    expect(momentulAnaf('202601151030')).toContain('Europe/Bucharest');
    expect(momentulAnaf('202607151030')).toContain('Europe/Bucharest');
  });

  it('🟥 control negativ: ce nu se potriveşte cu tiparul rămâne null, nu ghicit', () => {
    expect(momentulAnaf('2026-07-26')).toBeNull();
    expect(momentulAnaf('20260726')).toBeNull();
    expect(momentulAnaf('2026072610305')).toBeNull();
    expect(momentulAnaf('')).toBeNull();
    expect(momentulAnaf(null)).toBeNull();
    expect(momentulAnaf(undefined)).toBeNull();
    expect(momentulAnaf(202607261030)).toBeNull();
  });
});

const FACTURA_EUR = `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:cen.eu:en16931:2017#compliant#urn:efactura.mfinante.ro:CIUS-RO:1.0.1</cbc:CustomizationID>
  <cbc:ID>FURNIZOR-2026-00042</cbc:ID>
  <cbc:IssueDate>2026-07-15</cbc:IssueDate>
  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
  <cbc:TaxCurrencyCode>RON</cbc:TaxCurrencyCode>
  <cac:AccountingSupplierParty><cac:Party>
    <cac:PartyName><cbc:Name>Piese Auto Vest</cbc:Name></cac:PartyName>
    <cac:PartyLegalEntity><cbc:RegistrationName>PIESE AUTO VEST SRL</cbc:RegistrationName></cac:PartyLegalEntity>
  </cac:Party></cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty><cac:Party>
    <cac:PartyLegalEntity><cbc:RegistrationName>DEALERUL MEU SRL</cbc:RegistrationName></cac:PartyLegalEntity>
  </cac:Party></cac:AccountingCustomerParty>
  <cac:TaxTotal><cbc:TaxAmount currencyID="RON">1071.00</cbc:TaxAmount></cac:TaxTotal>
  <cac:TaxTotal><cbc:TaxAmount currencyID="EUR">210.00</cbc:TaxAmount></cac:TaxTotal>
  <cac:LegalMonetaryTotal>
    <cbc:TaxExclusiveAmount currencyID="EUR">1000.00</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="EUR">1210.00</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="EUR">1210.00</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
  <cac:InvoiceLine><cbc:ID>1</cbc:ID></cac:InvoiceLine>
</Invoice>`;

const NOTA_CREDIT_FARA_PREFIXE = `<?xml version="1.0"?>
<CreditNote xmlns="urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2">
  <ID>STORNO-7</ID>
  <IssueDate>2026-07-20</IssueDate>
  <DocumentCurrencyCode>RON</DocumentCurrencyCode>
  <AccountingSupplierParty><Party>
    <PartyLegalEntity><RegistrationName>ALT FURNIZOR SRL</RegistrationName></PartyLegalEntity>
  </Party></AccountingSupplierParty>
  <TaxTotal><TaxAmount currencyID="RON">-21.00</TaxAmount></TaxTotal>
  <LegalMonetaryTotal>
    <TaxExclusiveAmount currencyID="RON">-100.00</TaxExclusiveAmount>
    <TaxInclusiveAmount currencyID="RON">-121.00</TaxInclusiveAmount>
  </LegalMonetaryTotal>
</CreditNote>`;

const ANTET_CU_ERORI = `<header xmlns="mfp:anaf:dgti:efactura:stareMesajFactura:v1">
  <Errors errorMessage="[BR-RO-010]-CompanyID lipseste"/>
</header>`;

describe('alegeFacturaDinArhiva — arhiva are DOUĂ fişiere', () => {
  it('alege factura, nu semnătura', () => {
    const ales = alegeFacturaDinArhiva({
      '4147483647.xml': FACTURA_EUR,
      'semnatura_4147483647.xml': '<Signature>...</Signature>',
    });

    expect(ales).toBe('4147483647.xml');
  });

  it('alege şi o notă de credit — un storno primit e tot un document', () => {
    expect(
      alegeFacturaDinArhiva({
        'x.xml': NOTA_CREDIT_FARA_PREFIXE,
        'signature_x.xml': '<Signature/>',
      })
    ).toBe('x.xml');
  });

  it('🟥 control negativ: arhiva cu antet de erori NU e o factură', () => {
    /* Mesajele „ERORI FACTURA" au tot un XML înăuntru. Fără verificarea
       rădăcinii ar intra în bază un rând cu toate câmpurile goale şi nimeni
       n-ar şti de ce. */
    expect(alegeFacturaDinArhiva({ '9999.xml': ANTET_CU_ERORI })).toBeNull();
  });

  it('🟥 control negativ: arhivă doar cu semnătura', () => {
    expect(alegeFacturaDinArhiva({ 'semnatura_1.xml': '<Signature/>' })).toBeNull();
  });

  it('🟥 control negativ: arhivă fără niciun XML', () => {
    expect(alegeFacturaDinArhiva({ 'citeste.txt': 'nimic aici' })).toBeNull();
  });
});

describe('citesteFacturaPrimita — trei capcane probate', () => {
  it('ia TVA-ul în moneda documentului, nu pe cel în lei', () => {
    /* Capcana banilor: factura în euro poartă TVA-ul spus de două ori. Cine ia
       „primul găsit" ar scrie 1.071 într-un câmp de euro — de cinci ori mai
       mult decât datorează furnizorul. Aici blocul în lei e chiar PRIMUL în
       document, tocmai ca proba să conteze. */
    const f = citesteFacturaPrimita(FACTURA_EUR);

    expect(f.currency).toBe('EUR');
    expect(f.vat_total).toBe(210);
    expect(f.total_without_vat).toBe(1000);
    expect(f.total_with_vat).toBe(1210);
  });

  it('ia furnizorul, nu propriul dealer', () => {
    /* Furnizorul şi clientul au aceleaşi etichete, doar alt părinte. */
    expect(citesteFacturaPrimita(FACTURA_EUR).supplier_name).toBe('PIESE AUTO VEST SRL');
  });

  it('cade pe numele comercial când lipseşte denumirea legală', () => {
    const faraDenumireLegala = FACTURA_EUR.replace(
      /<cac:PartyLegalEntity><cbc:RegistrationName>PIESE AUTO VEST SRL<\/cbc:RegistrationName><\/cac:PartyLegalEntity>/,
      ''
    );

    expect(citesteFacturaPrimita(faraDenumireLegala).supplier_name).toBe('Piese Auto Vest');
  });

  it('ia numărul facturii, nu identificatorul de standard dinaintea lui', () => {
    /* `CustomizationID` şi `ProfileID` stau ÎNAINTEA numărului şi se termină
       tot în „ID". Un cititor neatent ar scrie „urn:cen.eu:en16931…" ca număr
       de factură. */
    expect(citesteFacturaPrimita(FACTURA_EUR).invoice_number).toBe('FURNIZOR-2026-00042');
    expect(citesteFacturaPrimita(FACTURA_EUR).invoice_date).toBe('2026-07-15');
  });

  it('citeşte şi un XML fără prefixe de namespace', () => {
    /* Fiecare furnizor îşi alege prefixele, sau niciunul. */
    const f = citesteFacturaPrimita(NOTA_CREDIT_FARA_PREFIXE);

    expect(f.supplier_name).toBe('ALT FURNIZOR SRL');
    expect(f.invoice_number).toBe('STORNO-7');
    expect(f.currency).toBe('RON');
  });

  it('păstrează semnul minus al unui storno', () => {
    const f = citesteFacturaPrimita(NOTA_CREDIT_FARA_PREFIXE);

    expect(f.total_without_vat).toBe(-100);
    expect(f.vat_total).toBe(-21);
    expect(f.total_with_vat).toBe(-121);
  });

  it('🟥 control negativ: ce nu se poate citi rămâne null, NU zero', () => {
    /* Regula casei: un câmp gol se arată ca „date lipsă". O sumă inventată
       arată exact ca una adevărată — şi dealerul şi-ar face contabilitatea pe
       ea. */
    const f = citesteFacturaPrimita('<ceva><altceva>3</altceva></ceva>');

    expect(f.supplier_name).toBeNull();
    expect(f.invoice_number).toBeNull();
    expect(f.currency).toBeNull();
    expect(f.total_without_vat).toBeNull();
    expect(f.vat_total).toBeNull();
    expect(f.total_with_vat).toBeNull();
  });

  it('🟥 control negativ: o sumă care nu e număr nu devine zero', () => {
    const stricata = FACTURA_EUR.replace('1000.00', 'necunoscut');

    expect(citesteFacturaPrimita(stricata).total_without_vat).toBeNull();
  });
});
