import { describe, expect, it } from 'vitest';
import { parseFeatureGateError, translateDbError } from '@/lib/translateDbError';

describe('translateDbError', () => {
  it('translates "PDI not completed"', () => {
    expect(translateDbError('PDI not completed')).toBe(
      'PDI (inspecția pre-livrare) nu este finalizată'
    );
  });

  it('translates "Detailing not completed"', () => {
    expect(translateDbError('Detailing not completed')).toBe('Detailing-ul nu este finalizat');
  });

  it('translates "RCA not issued"', () => {
    expect(translateDbError('RCA not issued')).toBe('RCA nu a fost emisă');
  });

  it('translates "Invoice not issued"', () => {
    expect(translateDbError('Invoice not issued')).toBe('Factura nu a fost emisă');
  });

  it('translates "Plates not done"', () => {
    expect(translateDbError('Plates not done')).toBe('Numerele nu au fost înmatriculate');
  });

  it('translates "Handover not signed"', () => {
    expect(translateDbError('Handover not signed')).toBe('Procesul verbal nu a fost semnat');
  });

  it('translates "Payment not complete"', () => {
    expect(translateDbError('Payment not complete')).toBe('Plata nu este completă');
  });

  it('🟥 „lead not found" ajunge pe româneşte', () => {
    /* Fereastra de ştergere a lead-ului întreabă baza ce-l ţine pe loc. Când
       lead-ul a plecat între timp, `get_lead_delete_blockers` răspunde în
       engleză, iar anunţul roşu o arată ca atare.

       Găsit de `scripts/verifica-mesajele-in-engleza.py`, care citeşte TOATE
       mesajele ridicate de bază şi le compară cu harta de aici. Controlul
       negativ: scoate rândul din `ERROR_MAP` şi proba cade. */
    expect(translateDbError('lead not found')).toBe(
      'Lead-ul nu mai există — poate l-a șters altcineva între timp.'
    );
  });

  it('translates "duplicate key value violates unique constraint"', () => {
    expect(
      translateDbError('duplicate key value violates unique constraint "customers_pkey"')
    ).toBe('Înregistrare duplicată — verificați datele');
  });

  it('translates idx_sales_unique_active_car (specific car-already-sold case)', () => {
    expect(
      translateDbError(
        'duplicate key value violates unique constraint "idx_sales_unique_active_car"'
      )
    ).toBe(
      'Această mașină are deja o vânzare activă pentru alt client. Anulează sau finalizează vânzarea existentă înainte de a marca acest deal drept câștigat.'
    );
  });

  it('translates contracts_parent_annex_uniq BEFORE the generic duplicate entry (Task 17)', () => {
    expect(
      translateDbError(
        'duplicate key value violates unique constraint "contracts_parent_annex_uniq"'
      )
    ).toBe('Există deja o anexă de acest tip pentru contractul selectat.');
  });

  it('other contract unique constraints still hit the generic duplicate entry', () => {
    expect(
      translateDbError('duplicate key value violates unique constraint "contracts_pkey"')
    ).toBe('Înregistrare duplicată — verificați datele');
  });

  it('translates "violates foreign key constraint"', () => {
    expect(
      translateDbError('update or delete on table "cars" violates foreign key constraint')
    ).toBe('Nu se poate șterge — există înregistrări asociate');
  });

  it('translates "violates check constraint"', () => {
    expect(translateDbError('new row violates check constraint "status_check"')).toBe(
      'Valoare invalidă — verificați câmpurile'
    );
  });

  it('translates "null value in column"', () => {
    expect(translateDbError('null value in column "name" of relation "customers"')).toBe(
      'Câmp obligatoriu lipsă'
    );
  });

  it('returns original message for unknown error', () => {
    const unknownMsg = 'Something completely unexpected happened';
    expect(translateDbError(unknownMsg)).toBe(unknownMsg);
  });

  it('returns empty string for empty input', () => {
    expect(translateDbError('')).toBe('');
  });

  it('matches partial messages containing known keys', () => {
    expect(translateDbError('Error: PDI not completed for this vehicle')).toBe(
      'PDI (inspecția pre-livrare) nu este finalizată'
    );
  });
});

describe('parseFeatureGateError', () => {
  it('parses a Gold-tier feature_not_in_plan error', () => {
    const result = parseFeatureGateError({
      code: '42501',
      message: 'feature_not_in_plan',
      hint: 'module.documents',
      details: '',
    });
    expect(result).toEqual({
      featureKey: 'module.documents',
      minPlan: 'Gold',
      message: 'Această acțiune necesită planul Gold. Vezi planurile →',
    });
  });

  it('parses a Platinum-tier feature_not_in_plan error', () => {
    const result = parseFeatureGateError({
      code: '42501',
      message: 'feature_not_in_plan',
      hint: 'module.invoices',
    });
    expect(result?.minPlan).toBe('Platinum');
    expect(result?.featureKey).toBe('module.invoices');
    expect(result?.message).toBe('Această acțiune necesită planul Platinum. Vezi planurile →');
  });

  it('handles all 9 gated feature keys', () => {
    const keys = [
      'module.test_drive',
      'module.documents',
      'module.tasks',
      'module.messages',
      'module.sales',
      'module.service',
      'module.invoices',
      'module.integrations',
    ] as const;
    for (const key of keys) {
      const result = parseFeatureGateError({ message: 'feature_not_in_plan', hint: key });
      expect(result?.featureKey).toBe(key);
    }
  });

  it('returns null for unrelated DB errors', () => {
    expect(parseFeatureGateError({ message: 'duplicate key value', hint: 'something' })).toBeNull();
  });

  it('returns null when hint is not a known FeatureKey (defense against malformed input)', () => {
    expect(
      parseFeatureGateError({ message: 'feature_not_in_plan', hint: 'module.bogus' })
    ).toBeNull();
    expect(parseFeatureGateError({ message: 'feature_not_in_plan', hint: '' })).toBeNull();
    expect(parseFeatureGateError({ message: 'feature_not_in_plan' })).toBeNull();
  });

  it('returns null for non-object inputs', () => {
    expect(parseFeatureGateError(null)).toBeNull();
    expect(parseFeatureGateError(undefined)).toBeNull();
    expect(parseFeatureGateError('feature_not_in_plan')).toBeNull();
    expect(parseFeatureGateError(42)).toBeNull();
  });
});
