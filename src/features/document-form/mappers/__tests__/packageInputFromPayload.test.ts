import { describe, expect, it } from 'vitest';
import { formValuesToInsert } from '@/features/document-form/mappers/formValuesToInsert';
import { packageInputFromPayload } from '@/features/document-form/mappers/packageInputFromPayload';
import type { DocumentFormData } from '@/features/document-form/schema';

/**
 * Regresie 2026-07-26: lista de câmpuri trimisă mutației de pachet era scrisă de
 * mână în `DocumentFormPage.runPackage` și rămăsese în urmă. Bifarea oricărei
 * anexe arunca tăcut `discount`, `lei_rate_mode` și `lei_manual_rate`, deci un
 * contract încheiat pe „BNR +1%" se tipărea la art. 4.1 cu „cursul BNR euro din
 * ziua efectuării plății". Fără anexe bifate, aceeași pagină salva corect —
 * motiv pentru care nu s-a văzut.
 */

const formData: DocumentFormData = {
  document_type: 'cvc_cadru',
  sale_id: 'sale-1',
  customer_id: 'cust-1',
  car_id: 'car-1',
  assigned_agent_id: 'agent-1',
  list_price: 15500,
  sale_price: 15000,
  down_payment: 3000,
  discount: 500,
  payment_method: 'transfer bancar',
  signed_date: '2026-07-26',
  lei_rate_mode: 'bnr_plus1',
  lei_manual_rate: 5.12,
  generate_anexa_spec: true,
} as DocumentFormData;

const selection = { anexa_spec: true, gdpr: false, pvr: false };

describe('packageInputFromPayload', () => {
  it('duce mai departe TOATE datele financiare, nu doar o parte', () => {
    const out = packageInputFromPayload(formValuesToInsert(formData), selection);

    expect(out.sale_price).toBe(15000);
    expect(out.down_payment).toBe(3000);
    // Cele trei care lipseau:
    expect(out.discount).toBe(500);
    expect(out.lei_rate_mode).toBe('bnr_plus1');
    expect(out.lei_manual_rate).toBe(5.12);

    expect(out.payment_method).toBe('transfer bancar');
    expect(out.signed_date).toBe('2026-07-26');
    expect(out.customer_id).toBe('cust-1');
    expect(out.car_id).toBe('car-1');
    expect(out.assigned_agent_id).toBe('agent-1');
    // Afacerea din care vine pachetul (7 aug 2026). Fără ea, bifezi „Generează
    // și anexa 1" și anexa iese nelegată de vânzare, deși cadrul e legat —
    // exact driftul de mai sus, repetat pe un câmp nou.
    expect(out.sale_id).toBe('sale-1');
    expect(out.selection).toBe(selection);
  });

  it('calea cu anexe salvează exact aceleași date ca cea fără anexe', () => {
    // Miezul regresiei: singura diferență între cele două căi trebuie să fie
    // tipul documentului și selecția anexelor — nu datele introduse de agent.
    const fara = formValuesToInsert(formData);
    const cu = packageInputFromPayload(fara, selection);

    // Lista de câmpuri se DERIVĂ din payload, nu se scrie de mână. Varianta
    // scrisă de mână a fost exact bug-ul pe care testul ăsta îl păzește: ea
    // însăși rămâne în urmă când apare un câmp nou, iar testul continuă să
    // treacă verde. Așa, un câmp nou e verificat din oficiu; ca să fie scutit,
    // cineva trebuie să vină aici și să scrie de ce.
    const SCUTITE = new Set([
      // Pachetul creează parentul cu tipul lui fix (PARENT_CONTRACT_TYPE) și
      // anexele cu tipul lor — de asta nu se propagă.
      'document_type',
      // Legătura părinte-anexă se face de mutație, cu id-ul parentului real.
      'parent_contract_id',
    ]);

    const campuri = (Object.keys(fara) as Array<keyof typeof fara>).filter(
      (camp) => !SCUTITE.has(camp as string)
    );
    expect(campuri.length, 'payload gol — testul nu verifică nimic').toBeGreaterThan(5);

    for (const camp of campuri) {
      expect(
        cu[camp as keyof typeof cu],
        `câmpul „${String(camp)}" se pierde pe calea cu anexe`
      ).toEqual(fara[camp]);
    }
  });

  it('nu inventează un mod de curs când agentul n-a ales unul explicit', () => {
    // `formValuesToInsert` pune deja default-ul `bnr`; mapperul nu trebuie să-l
    // suprascrie sau să-l piardă.
    const { lei_rate_mode: _drop, lei_manual_rate: _drop2, ...rest } = formData;
    const out = packageInputFromPayload(formValuesToInsert(rest as DocumentFormData), selection);
    expect(out.lei_rate_mode).toBe('bnr');
    expect(out.lei_manual_rate).toBeUndefined();
  });
});
