import { describe, expect, it } from 'vitest';
import {
  documentFormSchema,
  fieldsForTab,
  getTabWithFirstError,
  isFinancialDocument,
  isTestDriveDocument,
  TAB_BY_FIELD,
} from '@/features/document-form/schema';
import { CONTRACT_TYPES, getContractTypeInfo } from '@/hooks/useContracts';

// =============================================================================
// Extensibility fix (387eea8): document_type is a free registry slug, NOT the
// compile-time enum of the 7 defaults. Per-dealer custom slugs must pass form
// validation; unknown/inactive slugs are rejected server-side by
// useCreateContract's registry lookup (see contract-create-registry.test.ts).
// =============================================================================

describe('documentFormSchema — document_type as registry slug', () => {
  it('accepts an arbitrary per-dealer custom slug', () => {
    const result = documentFormSchema.safeParse({
      document_type: 'custom_dealer_doc',
    });

    expect(result.success).toBe(true);
  });

  it('custom slug skips the static requires-flags refinement (no customer/car required client-side)', () => {
    // Unknown slugs are not in CONTRACT_TYPES — superRefine must skip them
    // (registry lookup in useCreateContract enforces requires-flags instead).
    const result = documentFormSchema.safeParse({
      document_type: 'custom_dealer_doc',
      customer_id: undefined,
      car_id: undefined,
    });

    expect(result.success).toBe(true);
  });

  it('rejects empty string with the Romanian required message', () => {
    const result = documentFormSchema.safeParse({ document_type: '' });

    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === 'document_type');
      expect(issue?.message).toBe('Tipul documentului este obligatoriu');
    }
  });

  it('known default type still enforces requires-flags via the static map', () => {
    // 'oferta' requires both customer and car in CONTRACT_TYPES — the
    // enum→string widening must NOT have disabled the superRefine for
    // the 7 built-in types.
    const result = documentFormSchema.safeParse({ document_type: 'oferta' });

    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path[0]);
      expect(paths).toContain('customer_id');
      expect(paths).toContain('car_id');
    }
  });

  it('known default type with both parties passes', () => {
    const result = documentFormSchema.safeParse({
      document_type: 'oferta',
      customer_id: 'cust-1',
      car_id: 'car-1',
      // Added 2026-07-25: `oferta` prints the sale price, so the schema now
      // demands > 0. The parties alone no longer make a valid payload.
      sale_price: 21900,
    });

    expect(result.success).toBe(true);
  });
});

// =============================================================================
// Price > 0 (user 2026-07-25: „nu trebuie sa lasam 0 la pret").
// `sale_price` was `.min(0).optional()`, so an empty or zero price passed and
// the document then printed „0 EUR" to the client. Required only for the types
// whose template prints it — PRICE_REQUIRED_DOC_TYPES.
// =============================================================================

describe('documentFormSchema — sale_price must be > 0 where it is printed', () => {
  const parties = { customer_id: 'cust-1', car_id: 'car-1' };

  const priceIssue = (data: Record<string, unknown>) => {
    const result = documentFormSchema.safeParse(data);
    if (result.success) return null;
    return result.error.issues.find((i) => i.path[0] === 'sale_price') ?? null;
  };

  for (const type of ['oferta', 'cvc_cadru', 'cvc_national']) {
    it(`${type}: a missing price is rejected in Romanian`, () => {
      expect(priceIssue({ document_type: type, ...parties })?.message).toBe(
        'Prețul trebuie să fie mai mare decât 0'
      );
    });

    it(`${type}: an explicit 0 is rejected too`, () => {
      expect(priceIssue({ document_type: type, ...parties, sale_price: 0 })).not.toBeNull();
    });

    it(`${type}: a positive price passes`, () => {
      expect(priceIssue({ document_type: type, ...parties, sale_price: 1 })).toBeNull();
    });
  }

  it('anexa_spec cere preț de la 2026-07-26 — tipărește „VALOARE PLATĂ"', () => {
    // Scutirea a picat odată cu repunerea celor trei linii de preț din draft
    // [p014-p016]: cât timp anexa tipărea doar `car.list_price` un preț de
    // vânzare lipsă era inofensiv; acum ar ieși „VALOARE PLATĂ: —" pe hârtia
    // primită de client.
    expect(priceIssue({ document_type: 'anexa_spec', ...parties, sale_price: 0 })).not.toBeNull();
    expect(priceIssue({ document_type: 'anexa_spec', ...parties, sale_price: 1 })).toBeNull();
  });

  it('test_drive is exempt — it carries no price at all', () => {
    const result = documentFormSchema.safeParse({
      document_type: 'test_drive',
      ...parties,
      test_drive_date: '2026-08-01T10:00',
    });
    expect(result.success).toBe(true);
  });

  it('a custom dealer slug is exempt — the registry enforces its own rules', () => {
    const result = documentFormSchema.safeParse({ document_type: 'custom_dealer_doc' });
    expect(result.success).toBe(true);
  });

  it('avans and reducere legitimately stay 0', () => {
    const result = documentFormSchema.safeParse({
      document_type: 'oferta',
      ...parties,
      sale_price: 21900,
      down_payment: 0,
      discount: 0,
    });
    expect(result.success).toBe(true);
  });
});

describe('schema predicates accept arbitrary slugs (string, not ContractType)', () => {
  it('isFinancialDocument: financial defaults true, custom slug false, undefined false', () => {
    expect(isFinancialDocument('oferta')).toBe(true);
    expect(isFinancialDocument('cvc_cadru')).toBe(true);
    expect(isFinancialDocument('custom_dealer_doc')).toBe(false);
    expect(isFinancialDocument(undefined)).toBe(false);
  });

  it('isTestDriveDocument: only the test_drive slug', () => {
    expect(isTestDriveDocument('test_drive')).toBe(true);
    expect(isTestDriveDocument('custom_dealer_doc')).toBe(false);
    expect(isTestDriveDocument(undefined)).toBe(false);
  });
});

// =============================================================================
// Error routing (2026-07-25). The submit button lives on the LAST step, so a
// validation error on „Părți" used to do nothing visible: RHF set the error and
// tried to focus a field that isn't mounted. `getTabWithFirstError` sends the
// wizard to the step that owns the problem.
// =============================================================================

describe('getTabWithFirstError', () => {
  it('routes a missing client to „Părți", not to the step the user is on', () => {
    expect(getTabWithFirstError({ customer_id: { message: 'x' } })).toBe('parti');
  });

  it('routes a bad price to „Date"', () => {
    expect(getTabWithFirstError({ sale_price: { message: 'x' } })).toBe('date');
  });

  it('routes a missing type to „Tip Document"', () => {
    expect(getTabWithFirstError({ document_type: { message: 'x' } })).toBe('tip');
  });

  it('picks the EARLIEST step in wizard order when several have errors', () => {
    expect(
      getTabWithFirstError({
        sale_price: { message: 'x' },
        customer_id: { message: 'x' },
        document_type: { message: 'x' },
      })
    ).toBe('tip');
  });

  it('returns null when there is nothing to route', () => {
    expect(getTabWithFirstError({})).toBeNull();
  });

  it('ignores keys that are not form fields instead of guessing a step', () => {
    expect(getTabWithFirstError({ root: { message: 'x' } })).toBeNull();
  });
});

describe('TAB_BY_FIELD / fieldsForTab', () => {
  it('every schema field is assigned to a step — none is unroutable', () => {
    const schemaFields = Object.keys(documentFormSchema._def.schema.shape);
    expect(Object.keys(TAB_BY_FIELD).sort()).toEqual(schemaFields.sort());
  });

  it('the three steps partition the fields — no field in two steps', () => {
    const all = [...fieldsForTab('tip'), ...fieldsForTab('parti'), ...fieldsForTab('date')];
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBe(Object.keys(TAB_BY_FIELD).length);
  });

  it('„Continuă" on Părți validates exactly the parties fields', () => {
    expect(fieldsForTab('parti')).toEqual(['customer_id', 'car_id', 'assigned_agent_id']);
  });
});

// =============================================================================
// Label ⟷ validator agreement (2026-07-25). „Mașină" carried no `*` while 6 of
// the 7 types require it, so the requirement only appeared as an error after
// submit. PartiTab now derives the star from `getContractTypeInfo`, the SAME
// source the refinement reads — these tests pin that the two agree for every
// default type, so a future edit to one side can't drift from the other.
// =============================================================================

describe('requires-flags drive both the „*" and the validation', () => {
  const issuePaths = (documentType: string): string[] => {
    const result = documentFormSchema.safeParse({ document_type: documentType });
    return result.success ? [] : result.error.issues.map((i) => String(i.path[0]));
  };

  for (const type of CONTRACT_TYPES) {
    it(`${type.value}: car requirement matches requiresCar=${type.requiresCar}`, () => {
      expect(issuePaths(type.value).includes('car_id')).toBe(type.requiresCar);
    });

    it(`${type.value}: client requirement matches requiresCustomer=${type.requiresCustomer}`, () => {
      expect(issuePaths(type.value).includes('customer_id')).toBe(type.requiresCustomer);
    });
  }

  it('an unknown slug requires neither client-side — so it gets no „*" either', () => {
    expect(getContractTypeInfo('custom_dealer_doc').requiresCar).toBe(false);
    expect(getContractTypeInfo('custom_dealer_doc').requiresCustomer).toBe(false);
    expect(issuePaths('custom_dealer_doc')).toEqual([]);
  });
});

/**
 * Coerența sumelor (2026-07-26). În draftul partenerului aritmetica se închide:
 * preț listă 21.900 − reducere 300 = valoare plată 21.600 (Ofertă p013-p015).
 * La noi prețul de vânzare e câmp independent, deci nimic nu împiedica o ofertă
 * în care cele trei cifre TIPĂRITE nu se adună.
 */
describe('documentFormSchema — coerența dintre sume', () => {
  const parti = { customer_id: 'c-1', car_id: 'm-1' };
  const issue = (data: Record<string, unknown>, camp: string) => {
    const r = documentFormSchema.safeParse(data);
    if (r.success) return null;
    return r.error.issues.find((i) => i.path[0] === camp) ?? null;
  };

  it('avansul nu poate depăși prețul — altfel „Rest de plată" iese negativ', () => {
    const baza = { document_type: 'oferta', ...parti, sale_price: 15000 };
    expect(issue({ ...baza, down_payment: 20000 }, 'down_payment')).not.toBeNull();
    expect(issue({ ...baza, down_payment: 15000 }, 'down_payment')).toBeNull();
    expect(issue({ ...baza, down_payment: 0 }, 'down_payment')).toBeNull();
  });

  it('reducerea se măsoară față de prețul de LISTĂ, nu de cel final', () => {
    // Regula s-a mutat pe 2026-07-27, odată cu cele trei câmpuri din formular:
    // prețul final e acum REZULTATUL scăderii (listă − reducere, read-only),
    // deci a compara reducerea cu el ar fi circular — o reducere de 20.000 pe o
    // listă de 15.000 ar da final 0, iar 0 ≥ 20.000 e fals, deci ar trece.
    const baza = { document_type: 'oferta', ...parti, list_price: 15000, sale_price: 15000 };
    expect(issue({ ...baza, discount: 20000 }, 'discount')).not.toBeNull();
    expect(issue({ ...baza, discount: 15000 }, 'discount')).toBeNull();
    expect(issue({ ...baza, discount: 500 }, 'discount')).toBeNull();
  });

  it('fără preț de listă reducerea nu e verificată — n-are față de ce', () => {
    // Documentele fără mașină (sau cu o mașină fără preț) completează lista de
    // mână; până atunci nu există al doilea termen de comparat.
    const baza = { document_type: 'oferta', ...parti, sale_price: 15000 };
    expect(issue({ ...baza, discount: 20000 }, 'discount')).toBeNull();
  });

  it('„Curs manual" fără cifră e respins — documentul n-ar spune la ce curs', () => {
    const baza = { document_type: 'cvc_cadru', ...parti, sale_price: 15000 };
    expect(issue({ ...baza, lei_rate_mode: 'manual' }, 'lei_manual_rate')).not.toBeNull();
    expect(
      issue({ ...baza, lei_rate_mode: 'manual', lei_manual_rate: 0 }, 'lei_manual_rate')
    ).not.toBeNull();
    expect(
      issue({ ...baza, lei_rate_mode: 'manual', lei_manual_rate: 5.12 }, 'lei_manual_rate')
    ).toBeNull();
    // Modurile BNR nu cer cifră — o iau din feed.
    expect(issue({ ...baza, lei_rate_mode: 'bnr_plus1' }, 'lei_manual_rate')).toBeNull();
  });

  it('fără preț nu se plânge de avans — n-are cu ce compara', () => {
    const r = documentFormSchema.safeParse({
      document_type: 'gdpr',
      ...parti,
      down_payment: 999,
    });
    const avansIssue = r.success ? null : r.error.issues.find((i) => i.path[0] === 'down_payment');
    expect(avansIssue ?? null).toBeNull();
  });
});
