import { create } from 'xmlbuilder2';

export interface InvoiceXmlData {
  invoiceNumber: string;
  issueDate: string;
  dueDate?: string;
  currencyCode: string;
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
  }>;

  paymentMeansCode?: string;
  paymentNote?: string;
  note?: string;
}

const NS_INVOICE = 'urn:oasis:names:specification:ubl:schema:xsd:Invoice-2';
const NS_CAC = 'urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2';
const NS_CBC = 'urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2';

const CUSTOMIZATION_ID = 'urn:cen.eu:en16931:2017#compliant#urn:efactura.mfinante.ro:CIUS-RO:1.0.1';

function amt(value: number): string {
  return value.toFixed(2);
}

export function generateInvoiceXml(invoice: InvoiceXmlData): string {
  const doc = create({ version: '1.0', encoding: 'UTF-8' });

  const root = doc.ele(NS_INVOICE, 'Invoice');
  root.att('xmlns:cac', NS_CAC);
  root.att('xmlns:cbc', NS_CBC);

  root.ele(NS_CBC, 'cbc:CustomizationID').txt(CUSTOMIZATION_ID);
  root.ele(NS_CBC, 'cbc:ID').txt(invoice.invoiceNumber);
  root.ele(NS_CBC, 'cbc:IssueDate').txt(invoice.issueDate);

  if (invoice.dueDate) {
    root.ele(NS_CBC, 'cbc:DueDate').txt(invoice.dueDate);
  }

  root.ele(NS_CBC, 'cbc:InvoiceTypeCode').txt(invoice.invoiceTypeCode);

  if (invoice.note) {
    root.ele(NS_CBC, 'cbc:Note').txt(invoice.note);
  }

  root.ele(NS_CBC, 'cbc:DocumentCurrencyCode').txt(invoice.currencyCode);

  // --- AccountingSupplierParty ---
  buildSupplierParty(root, invoice.supplier);

  // --- AccountingCustomerParty ---
  buildCustomerParty(root, invoice.customer);

  // --- PaymentMeans ---
  if (invoice.paymentMeansCode) {
    const pm = root.ele(NS_CAC, 'cac:PaymentMeans');
    pm.ele(NS_CBC, 'cbc:PaymentMeansCode').txt(invoice.paymentMeansCode);

    if (invoice.paymentNote) {
      pm.ele(NS_CBC, 'cbc:PaymentNote').txt(invoice.paymentNote);
    }

    if (invoice.supplier.iban && invoice.paymentMeansCode === '42') {
      const account = pm.ele(NS_CAC, 'cac:PayeeFinancialAccount');
      account.ele(NS_CBC, 'cbc:ID').txt(invoice.supplier.iban);

      if (invoice.supplier.bank) {
        const branch = account.ele(NS_CAC, 'cac:FinancialInstitutionBranch');
        branch.ele(NS_CBC, 'cbc:Name').txt(invoice.supplier.bank);
      }
    }
  }

  // --- TaxTotal ---
  buildTaxTotal(root, invoice);

  // --- LegalMonetaryTotal ---
  buildLegalMonetaryTotal(root, invoice.totals, invoice.currencyCode);

  // --- InvoiceLines ---
  for (const line of invoice.lines) {
    buildInvoiceLine(root, line, invoice.currencyCode);
  }

  return doc.end({ prettyPrint: true });
}

function buildSupplierParty(root: ReturnType<typeof create>, supplier: InvoiceXmlData['supplier']) {
  const asp = root.ele(NS_CAC, 'cac:AccountingSupplierParty');
  const party = asp.ele(NS_CAC, 'cac:Party');

  // PartyName
  party.ele(NS_CAC, 'cac:PartyName').ele(NS_CBC, 'cbc:Name').txt(supplier.name);

  // PostalAddress
  const addr = party.ele(NS_CAC, 'cac:PostalAddress');
  addr.ele(NS_CBC, 'cbc:StreetName').txt(supplier.address);
  addr.ele(NS_CBC, 'cbc:CityName').txt(supplier.city);

  if (supplier.postalCode) {
    addr.ele(NS_CBC, 'cbc:PostalZone').txt(supplier.postalCode);
  }

  addr.ele(NS_CBC, 'cbc:CountrySubentity').txt(supplier.county);
  addr.ele(NS_CAC, 'cac:Country').ele(NS_CBC, 'cbc:IdentificationCode').txt(supplier.countryCode);

  // PartyTaxScheme
  const pts = party.ele(NS_CAC, 'cac:PartyTaxScheme');
  pts.ele(NS_CBC, 'cbc:CompanyID').txt(`RO${supplier.cui}`);
  pts.ele(NS_CAC, 'cac:TaxScheme').ele(NS_CBC, 'cbc:ID').txt('VAT');

  // PartyLegalEntity
  const ple = party.ele(NS_CAC, 'cac:PartyLegalEntity');
  ple.ele(NS_CBC, 'cbc:RegistrationName').txt(supplier.name);

  if (supplier.regCom) {
    ple.ele(NS_CBC, 'cbc:CompanyID').txt(supplier.regCom);
  }

  // Contact
  if (supplier.phone || supplier.email) {
    const contact = party.ele(NS_CAC, 'cac:Contact');
    if (supplier.phone) {
      contact.ele(NS_CBC, 'cbc:Telephone').txt(supplier.phone);
    }
    if (supplier.email) {
      contact.ele(NS_CBC, 'cbc:ElectronicMail').txt(supplier.email);
    }
  }
}

function buildCustomerParty(root: ReturnType<typeof create>, customer: InvoiceXmlData['customer']) {
  const acp = root.ele(NS_CAC, 'cac:AccountingCustomerParty');
  const party = acp.ele(NS_CAC, 'cac:Party');

  // PartyName
  party.ele(NS_CAC, 'cac:PartyName').ele(NS_CBC, 'cbc:Name').txt(customer.name);

  // PostalAddress
  if (customer.address || customer.city) {
    const addr = party.ele(NS_CAC, 'cac:PostalAddress');

    if (customer.address) {
      addr.ele(NS_CBC, 'cbc:StreetName').txt(customer.address);
    }
    if (customer.city) {
      addr.ele(NS_CBC, 'cbc:CityName').txt(customer.city);
    }
    if (customer.county) {
      addr.ele(NS_CBC, 'cbc:CountrySubentity').txt(customer.county);
    }

    addr.ele(NS_CAC, 'cac:Country').ele(NS_CBC, 'cbc:IdentificationCode').txt(customer.countryCode);
  }

  // PartyTaxScheme — only for B2B (customer has CUI)
  if (customer.cui) {
    const pts = party.ele(NS_CAC, 'cac:PartyTaxScheme');
    pts.ele(NS_CBC, 'cbc:CompanyID').txt(`RO${customer.cui}`);
    pts.ele(NS_CAC, 'cac:TaxScheme').ele(NS_CBC, 'cbc:ID').txt('VAT');
  }

  // PartyLegalEntity
  const ple = party.ele(NS_CAC, 'cac:PartyLegalEntity');
  ple.ele(NS_CBC, 'cbc:RegistrationName').txt(customer.name);

  if (customer.cui) {
    ple.ele(NS_CBC, 'cbc:CompanyID').txt(customer.cui);
  } else if (customer.cnp) {
    ple.ele(NS_CBC, 'cbc:CompanyID').txt(customer.cnp);
  }

  // Contact
  if (customer.phone || customer.email) {
    const contact = party.ele(NS_CAC, 'cac:Contact');
    if (customer.phone) {
      contact.ele(NS_CBC, 'cbc:Telephone').txt(customer.phone);
    }
    if (customer.email) {
      contact.ele(NS_CBC, 'cbc:ElectronicMail').txt(customer.email);
    }
  }
}

function buildTaxTotal(root: ReturnType<typeof create>, invoice: InvoiceXmlData) {
  const tt = root.ele(NS_CAC, 'cac:TaxTotal');

  const totalTax = invoice.vatBreakdown.reduce((sum, v) => sum + v.taxAmount, 0);

  tt.ele(NS_CBC, 'cbc:TaxAmount').att('currencyID', invoice.currencyCode).txt(amt(totalTax));

  for (const vat of invoice.vatBreakdown) {
    const sub = tt.ele(NS_CAC, 'cac:TaxSubtotal');

    sub
      .ele(NS_CBC, 'cbc:TaxableAmount')
      .att('currencyID', invoice.currencyCode)
      .txt(amt(vat.taxableAmount));

    sub
      .ele(NS_CBC, 'cbc:TaxAmount')
      .att('currencyID', invoice.currencyCode)
      .txt(amt(vat.taxAmount));

    const tc = sub.ele(NS_CAC, 'cac:TaxCategory');
    tc.ele(NS_CBC, 'cbc:ID').txt(vat.vatCategoryCode);
    tc.ele(NS_CBC, 'cbc:Percent').txt(String(vat.vatRate));
    tc.ele(NS_CAC, 'cac:TaxScheme').ele(NS_CBC, 'cbc:ID').txt('VAT');
  }
}

function buildLegalMonetaryTotal(
  root: ReturnType<typeof create>,
  totals: InvoiceXmlData['totals'],
  currencyCode: string
) {
  const lmt = root.ele(NS_CAC, 'cac:LegalMonetaryTotal');

  lmt
    .ele(NS_CBC, 'cbc:LineExtensionAmount')
    .att('currencyID', currencyCode)
    .txt(amt(totals.lineExtensionAmount));

  lmt
    .ele(NS_CBC, 'cbc:TaxExclusiveAmount')
    .att('currencyID', currencyCode)
    .txt(amt(totals.taxExclusiveAmount));

  lmt
    .ele(NS_CBC, 'cbc:TaxInclusiveAmount')
    .att('currencyID', currencyCode)
    .txt(amt(totals.taxInclusiveAmount));

  lmt
    .ele(NS_CBC, 'cbc:PayableAmount')
    .att('currencyID', currencyCode)
    .txt(amt(totals.payableAmount));
}

function buildInvoiceLine(
  root: ReturnType<typeof create>,
  line: InvoiceXmlData['lines'][number],
  currencyCode: string
) {
  const il = root.ele(NS_CAC, 'cac:InvoiceLine');

  il.ele(NS_CBC, 'cbc:ID').txt(String(line.id));

  il.ele(NS_CBC, 'cbc:InvoicedQuantity').att('unitCode', line.unitCode).txt(String(line.quantity));

  il.ele(NS_CBC, 'cbc:LineExtensionAmount')
    .att('currencyID', currencyCode)
    .txt(amt(line.lineTotal));

  // Item
  const item = il.ele(NS_CAC, 'cac:Item');
  item.ele(NS_CBC, 'cbc:Name').txt(line.description);

  if (line.vin) {
    item.ele(NS_CAC, 'cac:SellersItemIdentification').ele(NS_CBC, 'cbc:ID').txt(line.vin);
  }

  // ClassifiedTaxCategory on Item
  const ctc = item.ele(NS_CAC, 'cac:ClassifiedTaxCategory');
  ctc.ele(NS_CBC, 'cbc:ID').txt(line.vatCategoryCode);
  ctc.ele(NS_CBC, 'cbc:Percent').txt(String(line.vatRate));
  ctc.ele(NS_CAC, 'cac:TaxScheme').ele(NS_CBC, 'cbc:ID').txt('VAT');

  // Price
  il.ele(NS_CAC, 'cac:Price')
    .ele(NS_CBC, 'cbc:PriceAmount')
    .att('currencyID', currencyCode)
    .txt(amt(line.unitPrice));
}
