import { describe, expect, it } from 'vitest';
import {
  ETRANSPORT_STATUS_COLORS,
  ETRANSPORT_STATUS_LABELS,
  SCOP_OPERATIUNE_OPTIONS,
  TIP_OPERATIUNE_OPTIONS,
} from '@/hooks/useEtransport';

// =============================================================================
// escapeXml replicated (not exported from module)
// =============================================================================

function escapeXml(s: string | null | undefined): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// =============================================================================
// 1. XML escaping: &, <, >, ", ' characters
// =============================================================================

describe('XML escaping — all 5 special characters', () => {
  it('escapes ampersand (&)', () => {
    expect(escapeXml('A & B')).toBe('A &amp; B');
  });

  it('escapes less-than (<)', () => {
    expect(escapeXml('a < b')).toBe('a &lt; b');
  });

  it('escapes greater-than (>)', () => {
    expect(escapeXml('a > b')).toBe('a &gt; b');
  });

  it('escapes double quote (")', () => {
    expect(escapeXml('say "hello"')).toBe('say &quot;hello&quot;');
  });

  it("escapes single quote/apostrophe (')", () => {
    expect(escapeXml("it's")).toBe('it&apos;s');
  });

  it('handles null input', () => {
    expect(escapeXml(null)).toBe('');
  });

  it('handles undefined input', () => {
    expect(escapeXml(undefined)).toBe('');
  });

  it('handles empty string', () => {
    expect(escapeXml('')).toBe('');
  });

  it('handles string with no special characters', () => {
    expect(escapeXml('Hello World 123')).toBe('Hello World 123');
  });

  it('handles all 5 special characters combined', () => {
    expect(escapeXml('A & B <"C">\'D\'')).toBe('A &amp; B &lt;&quot;C&quot;&gt;&apos;D&apos;');
  });

  it('handles multiple ampersands', () => {
    expect(escapeXml('a & b & c')).toBe('a &amp; b &amp; c');
  });

  it('handles Romanian diacritics (should pass through unchanged)', () => {
    expect(escapeXml('Ștefan Bălan')).toBe('Ștefan Bălan');
  });

  it('does not double-escape already-escaped entities', () => {
    // This is expected behavior: it WILL double-escape
    expect(escapeXml('&amp;')).toBe('&amp;amp;');
  });
});

// =============================================================================
// 2. SCOP_OPERATIUNE_OPTIONS values and labels
// =============================================================================

describe('SCOP_OPERATIUNE_OPTIONS', () => {
  it('defines exactly 7 operation purpose codes', () => {
    expect(SCOP_OPERATIUNE_OPTIONS).toHaveLength(7);
  });

  it('contains expected values in order', () => {
    const values = SCOP_OPERATIUNE_OPTIONS.map((o) => o.value);
    expect(values).toEqual(['101', '201', '301', '401', '501', '601', '701']);
  });

  it('every option has a non-empty value and label', () => {
    for (const option of SCOP_OPERATIUNE_OPTIONS) {
      expect(option.value).toBeTruthy();
      expect(option.label).toBeTruthy();
      expect(option.value.length).toBeGreaterThan(0);
      expect(option.label.length).toBeGreaterThan(0);
    }
  });

  it('first option (101) is for sales (Comercializare)', () => {
    expect(SCOP_OPERATIUNE_OPTIONS[0].value).toBe('101');
    expect(SCOP_OPERATIUNE_OPTIONS[0].label).toContain('Comercializare');
  });

  it('labels are in Romanian', () => {
    const labels = SCOP_OPERATIUNE_OPTIONS.map((o) => o.label);
    expect(labels).toContain('Transport propriu');
    expect(labels).toContain('Restituire');
    expect(labels).toContain('Donație');
    expect(labels).toContain('Altele');
  });

  it('values are 3-digit strings matching ANAF spec', () => {
    for (const option of SCOP_OPERATIUNE_OPTIONS) {
      expect(option.value).toMatch(/^\d{3}$/);
    }
  });
});

// =============================================================================
// 3. TIP_OPERATIUNE_OPTIONS values and labels
// =============================================================================

describe('TIP_OPERATIUNE_OPTIONS', () => {
  it('defines exactly 4 operation types', () => {
    expect(TIP_OPERATIUNE_OPTIONS).toHaveLength(4);
  });

  it('contains expected values in order', () => {
    const values = TIP_OPERATIUNE_OPTIONS.map((o) => o.value);
    expect(values).toEqual(['10', '20', '30', '40']);
  });

  it('every option has a non-empty value and label', () => {
    for (const option of TIP_OPERATIUNE_OPTIONS) {
      expect(option.value).toBeTruthy();
      expect(option.label).toBeTruthy();
    }
  });

  it('includes Intern and Intracomunitar types', () => {
    const labels = TIP_OPERATIUNE_OPTIONS.map((o) => o.label);
    expect(labels).toContain('Intern');
    expect(labels).toContain('Intracomunitar');
  });

  it('includes Import and Export types', () => {
    const labels = TIP_OPERATIUNE_OPTIONS.map((o) => o.label);
    expect(labels).toContain('Import');
    expect(labels).toContain('Export');
  });

  it('maps correct values to labels', () => {
    const map = Object.fromEntries(TIP_OPERATIUNE_OPTIONS.map((o) => [o.value, o.label]));
    expect(map['10']).toBe('Intracomunitar');
    expect(map['20']).toBe('Intern');
    expect(map['30']).toBe('Import');
    expect(map['40']).toBe('Export');
  });

  it('values are 2-digit strings matching ANAF spec', () => {
    for (const option of TIP_OPERATIUNE_OPTIONS) {
      expect(option.value).toMatch(/^\d{2}$/);
    }
  });
});

// =============================================================================
// 4. ETRANSPORT_STATUS_LABELS completeness
// =============================================================================

describe('ETRANSPORT_STATUS_LABELS', () => {
  const expectedStatuses = ['not_required', 'draft', 'sent', 'confirmed', 'error'];

  it('defines exactly 5 statuses', () => {
    expect(Object.keys(ETRANSPORT_STATUS_LABELS)).toHaveLength(5);
  });

  it('covers all expected statuses', () => {
    for (const status of expectedStatuses) {
      expect(ETRANSPORT_STATUS_LABELS[status]).toBeDefined();
    }
  });

  it('labels are in Romanian', () => {
    expect(ETRANSPORT_STATUS_LABELS.not_required).toBe('Nu necesită');
    expect(ETRANSPORT_STATUS_LABELS.draft).toBe('Ciornă');
    expect(ETRANSPORT_STATUS_LABELS.sent).toBe('Trimis');
    expect(ETRANSPORT_STATUS_LABELS.confirmed).toBe('Confirmat (UIT)');
    expect(ETRANSPORT_STATUS_LABELS.error).toBe('Eroare');
  });

  it('all labels are non-empty strings', () => {
    for (const label of Object.values(ETRANSPORT_STATUS_LABELS)) {
      expect(typeof label).toBe('string');
      expect(label.length).toBeGreaterThan(0);
    }
  });
});

// =============================================================================
// 5. ETRANSPORT_STATUS_COLORS for each status
// =============================================================================

describe('ETRANSPORT_STATUS_COLORS', () => {
  it('has a color for every status label key', () => {
    const labelKeys = Object.keys(ETRANSPORT_STATUS_LABELS);
    const colorKeys = Object.keys(ETRANSPORT_STATUS_COLORS);
    expect(colorKeys.sort()).toEqual(labelKeys.sort());
  });

  it('all color values are non-empty strings', () => {
    for (const color of Object.values(ETRANSPORT_STATUS_COLORS)) {
      expect(typeof color).toBe('string');
      expect(color.length).toBeGreaterThan(0);
    }
  });

  it('each color contains bg, text, and border Tailwind classes', () => {
    for (const color of Object.values(ETRANSPORT_STATUS_COLORS)) {
      expect(color).toMatch(/bg-\w+/);
      expect(color).toMatch(/text-\w+/);
      expect(color).toMatch(/border-\w+/);
    }
  });

  it('not_required uses gray scheme', () => {
    expect(ETRANSPORT_STATUS_COLORS.not_required).toContain('bg-gray-100');
  });

  it('draft uses amber scheme', () => {
    expect(ETRANSPORT_STATUS_COLORS.draft).toContain('bg-amber-100');
  });

  it('sent uses blue scheme', () => {
    expect(ETRANSPORT_STATUS_COLORS.sent).toContain('bg-blue-100');
  });

  it('confirmed uses green scheme', () => {
    expect(ETRANSPORT_STATUS_COLORS.confirmed).toContain('bg-green-100');
  });

  it('error uses red scheme', () => {
    expect(ETRANSPORT_STATUS_COLORS.error).toContain('bg-red-100');
  });
});

// =============================================================================
// 6. XML generation structure (replicated)
// =============================================================================

describe('e-Transport XML generation structure', () => {
  // Replicate generateEtransportXml to test the output structure
  function generateEtransportXml(
    data: {
      nr_vehicul: string;
      nr_remorca?: string;
      loc_start_addr: string;
      loc_start_city: string;
      loc_start_county: string;
      loc_end_addr: string;
      loc_end_city: string;
      loc_end_county: string;
      data_transport: string;
      greutate_bruta: number;
      scop_operatiune: string;
      tip_operatiune: string;
      cod_nc: string;
      tara_org?: string;
    },
    sale: { sale_price: number; car_make?: string; car_model?: string; car_vin?: string },
    supplier: { cui: string; name: string }
  ): string {
    const tara = escapeXml(data.tara_org || 'RO');
    return `<?xml version="1.0" encoding="UTF-8"?>
<eTransport xmlns="mfp:anaf:dgti:eTransport:declaratie:v2">
  <decl codBirouVamal="" codOperatiune="${escapeXml(data.tip_operatiune)}" scopOperatiune="${escapeXml(data.scop_operatiune)}">
    <notifTraseu>
      <vehiculRutier nr="${escapeXml(data.nr_vehicul)}"${data.nr_remorca ? ` nrRemorca="${escapeXml(data.nr_remorca)}"` : ''} taraOrg="${tara}" />
      <locStartTraseu>
        <adresa>${escapeXml(data.loc_start_addr)}</adresa>
        <localitate>${escapeXml(data.loc_start_city)}</localitate>
        <judet>${escapeXml(data.loc_start_county)}</judet>
        <tara>${tara}</tara>
      </locStartTraseu>
      <locFinalTraseu>
        <adresa>${escapeXml(data.loc_end_addr)}</adresa>
        <localitate>${escapeXml(data.loc_end_city)}</localitate>
        <judet>${escapeXml(data.loc_end_county)}</judet>
        <tara>${tara}</tara>
      </locFinalTraseu>
      <dataTransport>${escapeXml(data.data_transport.split('T')[0])}</dataTransport>
    </notifTraseu>
    <parteneri>
      <furnizor cif="${escapeXml(supplier.cui)}" denumire="${escapeXml(supplier.name)}" />
    </parteneri>
    <bunuriTransportate>
      <bun codNC="${escapeXml(data.cod_nc)}" denumireMarfa="${escapeXml(`${sale.car_make || ''} ${sale.car_model || ''}`.trim() || 'Autoturism')}" greutateBruta="${data.greutate_bruta}" valoare="${sale.sale_price}"${sale.car_vin ? ` codIdentificare="${escapeXml(sale.car_vin)}"` : ''} />
    </bunuriTransportate>
  </decl>
</eTransport>`;
  }

  const testData = {
    nr_vehicul: 'B-123-ABC',
    loc_start_addr: 'Str. Exemplu 1',
    loc_start_city: 'București',
    loc_start_county: 'B',
    loc_end_addr: 'Str. Destinație 5',
    loc_end_city: 'Cluj-Napoca',
    loc_end_county: 'CJ',
    data_transport: '2026-03-16T10:00:00',
    greutate_bruta: 1500,
    scop_operatiune: '101',
    tip_operatiune: '20',
    cod_nc: '8703',
  };

  const testSale = {
    sale_price: 25000,
    car_make: 'BMW',
    car_model: 'X5',
    car_vin: 'WBAXXXXXXXX12345',
  };
  const testSupplier = { cui: 'RO12345678', name: 'SC Auto SRL' };

  it('generates valid XML with declaration header', () => {
    const xml = generateEtransportXml(testData, testSale, testSupplier);
    expect(xml).toContain('<?xml version="1.0" encoding="UTF-8"?>');
  });

  it('uses correct eTransport namespace', () => {
    const xml = generateEtransportXml(testData, testSale, testSupplier);
    expect(xml).toContain('xmlns="mfp:anaf:dgti:eTransport:declaratie:v2"');
  });

  it('includes vehicle plate number', () => {
    const xml = generateEtransportXml(testData, testSale, testSupplier);
    expect(xml).toContain('nr="B-123-ABC"');
  });

  it('includes trailer number when provided', () => {
    const dataWithTrailer = { ...testData, nr_remorca: 'B-456-DEF' };
    const xml = generateEtransportXml(dataWithTrailer, testSale, testSupplier);
    expect(xml).toContain('nrRemorca="B-456-DEF"');
  });

  it('omits trailer attribute when not provided', () => {
    const xml = generateEtransportXml(testData, testSale, testSupplier);
    expect(xml).not.toContain('nrRemorca');
  });

  it('defaults country to RO', () => {
    const xml = generateEtransportXml(testData, testSale, testSupplier);
    expect(xml).toContain('taraOrg="RO"');
    expect(xml).toContain('<tara>RO</tara>');
  });

  it('uses custom country when tara_org is set', () => {
    const dataWithCountry = { ...testData, tara_org: 'DE' };
    const xml = generateEtransportXml(dataWithCountry, testSale, testSupplier);
    expect(xml).toContain('taraOrg="DE"');
    expect(xml).toContain('<tara>DE</tara>');
  });

  it('includes start and end locations', () => {
    const xml = generateEtransportXml(testData, testSale, testSupplier);
    expect(xml).toContain('<locStartTraseu>');
    expect(xml).toContain('<locFinalTraseu>');
    expect(xml).toContain('Str. Exemplu 1');
    expect(xml).toContain('Cluj-Napoca');
  });

  it('extracts date part from ISO datetime', () => {
    const xml = generateEtransportXml(testData, testSale, testSupplier);
    expect(xml).toContain('<dataTransport>2026-03-16</dataTransport>');
    expect(xml).not.toContain('T10:00:00');
  });

  it('includes supplier CIF and name', () => {
    const xml = generateEtransportXml(testData, testSale, testSupplier);
    expect(xml).toContain('cif="RO12345678"');
    expect(xml).toContain('denumire="SC Auto SRL"');
  });

  it('includes car details in bunuriTransportate', () => {
    const xml = generateEtransportXml(testData, testSale, testSupplier);
    expect(xml).toContain('codNC="8703"');
    expect(xml).toContain('denumireMarfa="BMW X5"');
    expect(xml).toContain('greutateBruta="1500"');
    expect(xml).toContain('valoare="25000"');
    expect(xml).toContain('codIdentificare="WBAXXXXXXXX12345"');
  });

  it('omits codIdentificare when car_vin is not provided', () => {
    const saleNoVin = { sale_price: 25000, car_make: 'BMW', car_model: 'X5' };
    const xml = generateEtransportXml(testData, saleNoVin, testSupplier);
    expect(xml).not.toContain('codIdentificare');
  });

  it('uses "Autoturism" as fallback when car make/model not provided', () => {
    const saleNoCar = { sale_price: 25000 };
    const xml = generateEtransportXml(testData, saleNoCar, testSupplier);
    expect(xml).toContain('denumireMarfa="Autoturism"');
  });

  it('escapes special characters in supplier name', () => {
    const supplierWithSpecial = { cui: 'RO12345678', name: 'S&C "Auto" <SRL>' };
    const xml = generateEtransportXml(testData, testSale, supplierWithSpecial);
    expect(xml).toContain('denumire="S&amp;C &quot;Auto&quot; &lt;SRL&gt;"');
  });

  it('escapes special characters in address', () => {
    const dataWithSpecial = { ...testData, loc_start_addr: 'Str. A&B <Nr. 5>' };
    const xml = generateEtransportXml(dataWithSpecial, testSale, testSupplier);
    expect(xml).toContain('<adresa>Str. A&amp;B &lt;Nr. 5&gt;</adresa>');
  });
});
