import { describe, expect, it } from 'vitest';
import { contractToFormValues } from '@/features/document-form/mappers/contractToFormValues';
import { emptyValues } from '@/features/document-form/mappers/emptyValues';
import { formValuesToInsert } from '@/features/document-form/mappers/formValuesToInsert';
import type { Contract } from '@/hooks/useContracts';

/**
 * Regression guard for the 2026-07-25 fix: the wizard used to write „Discount
 * (EUR)" into the `contract_data` JSONB blob while the `sale.discount` chip
 * reads the `contracts.discount` COLUMN, so every generated document printed
 * „0 €" no matter what the dealer typed (proven on 43/43 live oferte).
 *
 * The contract these tests pin: the form value lands on the COLUMN, never in
 * the blob — and re-opening a legacy row still shows its blob value.
 */
describe('document form — discount wiring (wizard → contracts.discount column)', () => {
  it('writes the discount to the column, not into contract_data', () => {
    const insert = formValuesToInsert({
      ...emptyValues({ document_type: 'oferta' }),
      discount: 300,
    });
    expect(insert.discount).toBe(300);
    expect(insert.contract_data).toBeUndefined();
  });

  it('leaves the discount undefined when the dealer types nothing', () => {
    const insert = formValuesToInsert(emptyValues({ document_type: 'oferta' }));
    expect(insert.discount).toBeUndefined();
    expect(insert.contract_data).toBeUndefined();
  });

  it('keeps a zero discount as an explicit 0 (not dropped like the old > 0 guard)', () => {
    const insert = formValuesToInsert({ ...emptyValues({ document_type: 'oferta' }), discount: 0 });
    expect(insert.discount).toBe(0);
  });

  it('edit mode prefers the column', () => {
    const contract = { discount: 500, contract_data: { discount: 222 } } as unknown as Contract;
    expect(contractToFormValues(contract).discount).toBe(500);
  });

  it('edit mode falls back to the legacy blob when the column is empty', () => {
    const legacy = { discount: null, contract_data: { discount: 222 } } as unknown as Contract;
    expect(contractToFormValues(legacy).discount).toBe(222);
  });
});
