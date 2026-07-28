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

/**
 * Agentul implicit pe un document NOU.
 *
 * Formularul tipărit de test drive spune „în prezența reprezentantului
 * societății: «agent»" și are o coloană de semnătură „Reprezentant:". Fără
 * agent, amândouă ieșeau „—" — o hârtie care declară că nu știm cine de la noi
 * a fost de față când a plecat mașina cu un străin la volan.
 */
describe('agentul implicit', () => {
  it('e cel logat, ca la formularul de test drive', () => {
    expect(emptyValues({ profile_id: 'profil-7' }).assigned_agent_id).toBe('profil-7');
  });

  it('rămâne gol dacă nu știm cine e logat', () => {
    expect(emptyValues().assigned_agent_id).toBe('');
  });

  it('ajunge în payload-ul de inserare, nu se pierde pe drum', () => {
    expect(formValuesToInsert(emptyValues({ profile_id: 'profil-7' })).assigned_agent_id).toBe(
      'profil-7'
    );
  });
});
