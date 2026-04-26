import { describe, expect, it } from 'vitest';
import { translateDbError } from '@/lib/translateDbError';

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
