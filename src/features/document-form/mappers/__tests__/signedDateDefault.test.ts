import { format } from 'date-fns';
import { describe, expect, it } from 'vitest';
import { contractToFormValues } from '@/features/document-form/mappers/contractToFormValues';
import { emptyValues } from '@/features/document-form/mappers/emptyValues';
import { formValuesToInsert } from '@/features/document-form/mappers/formValuesToInsert';
import type { Contract } from '@/hooks/useContracts';

// =============================================================================
// „Data:" on every default template resolves `contract.signed_date`, and an
// empty one printed „—" on the document handed to the client. New documents
// now default to TODAY; existing ones are left exactly as they are — opening a
// document must not stamp a date on it.
// =============================================================================

describe('signed_date default', () => {
  it('a new document starts on today, in local yyyy-MM-dd', () => {
    expect(emptyValues().signed_date).toBe(format(new Date(), 'yyyy-MM-dd'));
  });

  it('the default survives the insert mapper (it is what reaches the DB)', () => {
    expect(formValuesToInsert(emptyValues()).signed_date).toBe(format(new Date(), 'yyyy-MM-dd'));
  });

  it('the date is local, not UTC-shifted — no timezone-dependent off-by-one', () => {
    const iso = emptyValues().signed_date as string;
    const now = new Date();
    expect(iso).toBe(
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`
    );
  });

  it('edit mode keeps the existing date', () => {
    const values = contractToFormValues({ signed_date: '2026-06-11' } as Contract);
    expect(values.signed_date).toBe('2026-06-11');
  });

  it('edit mode leaves a document without a date empty — it is not backfilled', () => {
    const values = contractToFormValues({ signed_date: null } as Contract);
    expect(values.signed_date).toBe('');
  });
});
