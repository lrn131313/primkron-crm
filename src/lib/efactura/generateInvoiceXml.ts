import { cuiNumeric, cuiVatId } from './cui';

export interface InvoiceXmlData {
  invoiceNumber: string;
  issueDate: string;
  dueDate?: string;
  currencyCode: string;
  /**
   * TVA-ul total convertit în lei (BT-111). Se completează DOAR când
   * `currencyCode` nu e RON.
   *
   * ANAF cere ca orice factură într-altă monedă să declare și moneda de
   * raportare a taxei (BT-6 = RON) plus suma TVA în lei; fără ele Schematron-ul
   * respinge factura cu `BR-RO-030`, oricât de complete ar fi restul datelor.
   * Măsurat contra validatorului public: EUR fără BT-6 → nok BR-RO-030; cu BT-6
   * dar fără suma în lei → nok BR-53; cu amândouă → ok.
   */
  taxAmountRon?: number;
  invoiceTypeCode: string;

  supplier: {
    name: string;
    cui: string;
    regCom?: string;
    address: string;
    city: string;
    county: string;
    countryCode: string;
    postalCode?: string;
    phone?: string;
    email?: string;
    iban?: string;
    bank?: string;
  };

  customer: {
    name: string;
    cui?: string;
    cnp?: string;
    address?: string;
    city?: string;
    county?: string;
    countryCode: string;
    phone?: string;
    email?: string;
  };

  lines: Array<{
    id: number;
    description: string;
    quantity: number;
    unitCode: string;
    unitPrice: number;
    vatRate: number;
    vatCategoryCode: string;
    lineTotal: number;
    vatAmount: number;
    vin?: string;
  }>;

  totals: {
    lineExtensionAmount: number;
    taxExclusiveAmount: number;
    taxInclusiveAmount: number;
    payableAmount: number;
  };

  vatBreakdown: Array<{
    taxableAmount: number;
    taxAmount: number;
    vatRate: number;
    vatCategoryCode: string;
    /**
     * Motivul scutirii (BT-120). OBLIGATORIU când categoria e `E`.
     *
     * Măsurat pe validatorul public ANAF, 4 aug 2026: aceeași factură cu TVA 0
     * a fost RESPINSĂ fără el (`BR-E-10`) și acceptată cu el
     * (`{"stare":"ok"}`). Adică nicio factură scutită emisă până acum n-ar fi
     * trecut de ANAF.
     */
    taxExemptionReason?: string;
  }>;

  paymentMeansCode?: string;
  paymentNote?: string;
  note?: string;
}

const CUSTOMIZATION_ID = 'urn:cen.eu:en16931:2017#compliant#urn:efactura.mfinante.ro:CIUS-RO:1.0.1';

/** Moneda în care ANAF vrea raportată taxa, indiferent de moneda facturii. */
const MONEDA_RAPORTARE = 'RON';

function esc(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function amt(value: number): string {
  return value.toFixed(2);
}

function tag(name: string, value: string, attrs?: Record<string, string>): string {
  const attrStr = attrs
    ? Object.entries(attrs)
        .map(([k, v]) => ` ${k}="${esc(v)}"`)
        .join('')
    : '';
  return `<${name}${attrStr}>${esc(value)}</${name}>`;
}

function optTag(name: string, value: string | undefined | null): string {
  if (!value) return '';
  return tag(name, value);
}

function amtTag(name: string, value: number, currency: string): string {
  return `<${name} currencyID="${currency}">${amt(value)}</${name}>`;
}

function buildContact(phone?: string, email?: string): string {
  if (!phone && !email) return '';
  let xml = '<cac:Contact>';
  if (phone) xml += tag('cbc:Telephone', phone);
  if (email) xml += tag('cbc:ElectronicMail', email);
  xml += '</cac:Contact>';
  return xml;
}

function buildSupplier(s: InvoiceXmlData['supplier']): string {
  // `cuiVatId` în loc de `RO${s.cui}`: în bază CUI-urile au DEJA prefixul, deci
  // concatenarea producea `RORO12345678` şi ANAF respingea factura cu BR-CO-09.
  // Datele sunt inconsistente în ambele sensuri („RO12345678", „49548767",
  // „\tRO5509723", „ro34254632"), aşa că ştergerea lui `RO` ar fi fost la fel
  // de greşită ca adăugarea lui — trebuie normalizare, iar aceea exista deja
  // scrisă şi testată în `cui.ts`, doar că generatorul n-o folosea.
  const vatId = cuiVatId(s.cui);
  const taxScheme = vatId
    ? `<cac:PartyTaxScheme>
      ${tag('cbc:CompanyID', vatId)}
      <cac:TaxScheme>${tag('cbc:ID', 'VAT')}</cac:TaxScheme>
    </cac:PartyTaxScheme>`
    : '';

  return `<cac:AccountingSupplierParty>
  <cac:Party>
    <cac:PartyName>${tag('cbc:Name', s.name)}</cac:PartyName>
    <cac:PostalAddress>
      ${tag('cbc:StreetName', s.address)}
      ${tag('cbc:CityName', s.city)}
      ${optTag('cbc:PostalZone', s.postalCode)}
      ${tag('cbc:CountrySubentity', s.county)}
      <cac:Country>${tag('cbc:IdentificationCode', s.countryCode)}</cac:Country>
    </cac:PostalAddress>
    ${taxScheme}
    <cac:PartyLegalEntity>
      ${tag('cbc:RegistrationName', s.name)}
      ${optTag('cbc:CompanyID', s.regCom)}
    </cac:PartyLegalEntity>
    ${buildContact(s.phone, s.email)}
  </cac:Party>
</cac:AccountingSupplierParty>`;
}

function buildCustomer(c: InvoiceXmlData['customer']): string {
  const addressBlock =
    c.address || c.city
      ? `<cac:PostalAddress>
      ${optTag('cbc:StreetName', c.address)}
      ${optTag('cbc:CityName', c.city)}
      ${optTag('cbc:CountrySubentity', c.county)}
      <cac:Country>${tag('cbc:IdentificationCode', c.countryCode)}</cac:Country>
    </cac:PostalAddress>`
      : '';

  // Aceeaşi normalizare ca la furnizor. Garda era pe `c.cui` (truthy), deci un
  // câmp completat cu text care nu e CUI trecea şi emitea `ROceva`.
  const vatId = cuiVatId(c.cui);
  const taxScheme = vatId
    ? `<cac:PartyTaxScheme>
      ${tag('cbc:CompanyID', vatId)}
      <cac:TaxScheme>${tag('cbc:ID', 'VAT')}</cac:TaxScheme>
    </cac:PartyTaxScheme>`
    : '';

  // `PartyLegalEntity/CompanyID` poartă cifrele, fără prefix de ţară. Semantica
  // rămâne cea de dinainte; se schimbă doar faptul că valoarea e curăţată —
  // altfel un `'\tRO5509723'` din bază ajungea cu tab-ul cu tot în XML.
  const numeric = cuiNumeric(c.cui);
  const companyId = numeric
    ? tag('cbc:CompanyID', numeric)
    : c.cnp
      ? tag('cbc:CompanyID', c.cnp)
      : '';

  return `<cac:AccountingCustomerParty>
  <cac:Party>
    <cac:PartyName>${tag('cbc:Name', c.name)}</cac:PartyName>
    ${addressBlock}
    ${taxScheme}
    <cac:PartyLegalEntity>
      ${tag('cbc:RegistrationName', c.name)}
      ${companyId}
    </cac:PartyLegalEntity>
    ${buildContact(c.phone, c.email)}
  </cac:Party>
</cac:AccountingCustomerParty>`;
}

function buildPaymentMeans(invoice: InvoiceXmlData): string {
  if (!invoice.paymentMeansCode) return '';
  // `cbc:PaymentNote` NU face parte din cac:PaymentMeans în UBL 2.1 — validatorul
  // ANAF respinge fișierul cu cvc-complex-type.2.4.a. Termenul de plată e BT-20
  // și se emite ca `cac:PaymentTerms/cbc:Note`, mai jos.
  let xml = `<cac:PaymentMeans>
    ${tag('cbc:PaymentMeansCode', invoice.paymentMeansCode)}`;

  if (invoice.supplier.iban && invoice.paymentMeansCode === '42') {
    // Numele băncii NU se emite: UBL-CR-429 interzice explicit
    // PaymentMeans/PayeeFinancialAccount/FinancialInstitutionBranch/Name.
    // IBAN-ul e suficient pentru identificarea contului.
    xml += `<cac:PayeeFinancialAccount>
      ${tag('cbc:ID', invoice.supplier.iban)}
    </cac:PayeeFinancialAccount>`;
  }
  xml += '</cac:PaymentMeans>';
  return xml;
}

/**
 * BT-20 „Payment terms". Regula BR-CO-25 cere ca, atunci când suma de plată e
 * pozitivă, factura să aibă fie scadență (BT-9), fie termen de plată (BT-20).
 * Termenul se emite aici, nu în `PaymentMeans` — acolo schema îl respinge.
 */
function buildPaymentTerms(invoice: InvoiceXmlData): string {
  if (!invoice.paymentNote) return '';
  return `<cac:PaymentTerms>${tag('cbc:Note', invoice.paymentNote)}</cac:PaymentTerms>`;
}

function buildTaxTotal(invoice: InvoiceXmlData): string {
  const totalTax = invoice.vatBreakdown.reduce((sum, v) => sum + v.taxAmount, 0);
  let xml = `<cac:TaxTotal>
    ${amtTag('cbc:TaxAmount', totalTax, invoice.currencyCode)}`;

  for (const vat of invoice.vatBreakdown) {
    xml += `<cac:TaxSubtotal>
      ${amtTag('cbc:TaxableAmount', vat.taxableAmount, invoice.currencyCode)}
      ${amtTag('cbc:TaxAmount', vat.taxAmount, invoice.currencyCode)}
      <cac:TaxCategory>
        ${tag('cbc:ID', vat.vatCategoryCode)}
        ${tag('cbc:Percent', String(vat.vatRate))}
        ${vat.taxExemptionReason ? tag('cbc:TaxExemptionReason', vat.taxExemptionReason) : ''}
        <cac:TaxScheme>${tag('cbc:ID', 'VAT')}</cac:TaxScheme>
      </cac:TaxCategory>
    </cac:TaxSubtotal>`;
  }
  xml += '</cac:TaxTotal>';

  /* Al doilea TaxTotal, doar cu suma, e forma prin care UBL exprimă „aceeași
     taxă, spusă în moneda de raportare". Nu se repetă defalcarea pe cote —
     BT-111 e o singură valoare. */
  if (invoice.taxAmountRon !== undefined) {
    xml += `<cac:TaxTotal>
    ${amtTag('cbc:TaxAmount', invoice.taxAmountRon, MONEDA_RAPORTARE)}
  </cac:TaxTotal>`;
  }

  return xml;
}

function buildLine(line: InvoiceXmlData['lines'][number], currency: string): string {
  const vinBlock = line.vin
    ? `<cac:SellersItemIdentification>${tag('cbc:ID', line.vin)}</cac:SellersItemIdentification>`
    : '';

  return `<cac:InvoiceLine>
    ${tag('cbc:ID', String(line.id))}
    <cbc:InvoicedQuantity unitCode="${esc(line.unitCode)}">${line.quantity}</cbc:InvoicedQuantity>
    ${amtTag('cbc:LineExtensionAmount', line.lineTotal, currency)}
    <cac:Item>
      ${tag('cbc:Name', line.description)}
      ${vinBlock}
      <cac:ClassifiedTaxCategory>
        ${tag('cbc:ID', line.vatCategoryCode)}
        ${tag('cbc:Percent', String(line.vatRate))}
        <cac:TaxScheme>${tag('cbc:ID', 'VAT')}</cac:TaxScheme>
      </cac:ClassifiedTaxCategory>
    </cac:Item>
    <cac:Price>${amtTag('cbc:PriceAmount', line.unitPrice, currency)}</cac:Price>
  </cac:InvoiceLine>`;
}

export function generateInvoiceXml(invoice: InvoiceXmlData): string {
  const t = invoice.totals;
  const c = invoice.currencyCode;

  const lines = invoice.lines.map((l) => buildLine(l, c)).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"
         xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"
         xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  ${tag('cbc:CustomizationID', CUSTOMIZATION_ID)}
  ${tag('cbc:ID', invoice.invoiceNumber)}
  ${tag('cbc:IssueDate', invoice.issueDate)}
  ${optTag('cbc:DueDate', invoice.dueDate)}
  ${tag('cbc:InvoiceTypeCode', invoice.invoiceTypeCode)}
  ${optTag('cbc:Note', invoice.note)}
  ${tag('cbc:DocumentCurrencyCode', c)}
  ${invoice.taxAmountRon === undefined ? '' : tag('cbc:TaxCurrencyCode', MONEDA_RAPORTARE)}
  ${buildSupplier(invoice.supplier)}
  ${buildCustomer(invoice.customer)}
  ${buildPaymentMeans(invoice)}
  ${buildPaymentTerms(invoice)}
  ${buildTaxTotal(invoice)}
  <cac:LegalMonetaryTotal>
    ${amtTag('cbc:LineExtensionAmount', t.lineExtensionAmount, c)}
    ${amtTag('cbc:TaxExclusiveAmount', t.taxExclusiveAmount, c)}
    ${amtTag('cbc:TaxInclusiveAmount', t.taxInclusiveAmount, c)}
    ${amtTag('cbc:PayableAmount', t.payableAmount, c)}
  </cac:LegalMonetaryTotal>
  ${lines}
</Invoice>`;
}
