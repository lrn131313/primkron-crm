import { describe, expect, it } from 'vitest';
import { buildNewDocumentUrl } from '@/features/document-form/newDocumentUrl';

// =============================================================================
// Pipeline's „Generează ofertă" sent `?dealId=` for months — a parameter the
// wizard never read, so the form opened empty and the agent re-picked the client
// and car the lead already knew. These tests pin the params the wizard DOES read
// (see DocumentFormPage: type / customerId / carId / salePrice / tab).
// =============================================================================

describe('buildNewDocumentUrl', () => {
  it('passes the lead through as the params the wizard reads', () => {
    const url = buildNewDocumentUrl({
      type: 'oferta',
      customerId: 'cust-1',
      carId: 'car-1',
      salePrice: 21900,
    });
    const query = new URLSearchParams(url.split('?')[1]);

    expect(url.startsWith('/documente/nou?')).toBe(true);
    expect(query.get('type')).toBe('oferta');
    expect(query.get('customerId')).toBe('cust-1');
    expect(query.get('carId')).toBe('car-1');
    expect(query.get('salePrice')).toBe('21900');
    // The dead parameter must not come back.
    expect(url).not.toContain('dealId');
  });

  it('omits a car the lead does not have instead of sending an empty value', () => {
    const url = buildNewDocumentUrl({ type: 'oferta', customerId: 'cust-1', carId: null });
    expect(url).not.toContain('carId');
    expect(url).toContain('customerId=cust-1');
  });

  it('omits a zero or missing price — the schema would reject it anyway', () => {
    expect(buildNewDocumentUrl({ customerId: 'c', salePrice: 0 })).not.toContain('salePrice');
    expect(buildNewDocumentUrl({ customerId: 'c', salePrice: null })).not.toContain('salePrice');
  });

  it('returns the bare route when there is nothing to prefill', () => {
    expect(buildNewDocumentUrl()).toBe('/documente/nou');
    expect(buildNewDocumentUrl({ customerId: null, carId: null })).toBe('/documente/nou');
  });

  it('carries the tab param for call sites that deep-link a step', () => {
    expect(buildNewDocumentUrl({ tab: 'date' })).toBe('/documente/nou?tab=date');
  });
});

describe('programarea de test drive călătorește prin adresă', () => {
  it('`testDriveId` ajunge în adresă sub numele pe care îl citeşte formularul', () => {
    /* 🟥 Clasa măsurată aici: Pipeline a trimis luni de zile `?dealId=`, un
       nume pe care formularul nu-l citeşte, iar „Generează ofertă" deschidea un
       formular gol. Numele se scrie o singură dată, aici. */
    const url = buildNewDocumentUrl({ type: 'test_drive', testDriveId: 'td-1' });
    expect(url).toContain('testDriveId=td-1');
    expect(url).toContain('type=test_drive');
  });

  it('fără programare, adresa nu inventează rubrica', () => {
    expect(buildNewDocumentUrl({ type: 'test_drive' })).not.toContain('testDriveId');
    expect(buildNewDocumentUrl({ type: 'test_drive', testDriveId: null })).not.toContain(
      'testDriveId'
    );
  });
});
