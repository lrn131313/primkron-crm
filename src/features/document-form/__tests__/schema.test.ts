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
      // 2026-07-28: preţul final e derivat, deci SURSA lui — preţul de listă —
      // e cea cerută. Fără ea documentul ar tipări „0 EUR".
      list_price: 21900,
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

  /**
   * Ce verifică helper-ul: „documentul nu poate ieşi cu preţ 0".
   *
   * Câmpul pe care se raportează s-a mutat pe 2026-07-28 de pe `sale_price` (nerandat,
   * calculat) pe SURSELE lui — `list_price` / `discount`. Intenţia testelor de
   * mai jos e neschimbată; ce anume alege ruta e fixat separat, în
   * „preţul lipsă se raportează pe câmpul pe care omul îl poate corecta".
   */
  const priceIssue = (data: Record<string, unknown>) => {
    const result = documentFormSchema.safeParse(data);
    if (result.success) return null;
    return (
      result.error.issues.find((i) => i.path[0] === 'list_price' || i.path[0] === 'discount') ??
      null
    );
  };

  for (const type of ['oferta', 'cvc_cadru', 'cvc_national']) {
    it(`${type}: a missing price is rejected in Romanian`, () => {
      expect(priceIssue({ document_type: type, ...parties })?.message).toBe(
        'Completează prețul de listă — fără el documentul ar tipări „0 EUR" pe hârtia primită de client.'
      );
    });

    it(`${type}: an explicit 0 is rejected too`, () => {
      expect(
        priceIssue({ document_type: type, ...parties, list_price: 0, sale_price: 0 })
      ).not.toBeNull();
    });

    it(`${type}: a positive price passes`, () => {
      expect(
        priceIssue({ document_type: type, ...parties, list_price: 1, sale_price: 1 })
      ).toBeNull();
    });
  }

  it('anexa_spec cere preț de la 2026-07-26 — tipărește „VALOARE PLATĂ"', () => {
    // Scutirea a picat odată cu repunerea celor trei linii de preț din draft
    // [p014-p016]: cât timp anexa tipărea doar `car.list_price` un preț de
    // vânzare lipsă era inofensiv; acum ar ieși „VALOARE PLATĂ: —" pe hârtia
    // primită de client.
    expect(
      priceIssue({ document_type: 'anexa_spec', ...parties, list_price: 0, sale_price: 0 })
    ).not.toBeNull();
    expect(
      priceIssue({ document_type: 'anexa_spec', ...parties, list_price: 1, sale_price: 1 })
    ).toBeNull();
  });

  it('test_drive is exempt — it carries no price at all', () => {
    const result = documentFormSchema.safeParse({
      document_type: 'test_drive',
      // Poarta din 22 aug: acordul se naşte dintr-o programare. Fixtura o
      // primeşte ca să rămână despre PREŢ, care e ce verifică proba asta.
      test_drive_id: 'td-1',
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
      list_price: 21900,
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
    // `sale_id` s-a adăugat pe 7 aug 2026: e primul control de pe ecranul
    // „Părți" („Pornește de la o vânzare"), deci acolo îi e locul. Optional în
    // schemă, deci validarea trece oricum — dar dacă vreodată devine
    // obligatoriu pentru un tip de document, eroarea trebuie să ducă la tabul
    // ăsta, nu la altul.
    expect(fieldsForTab('parti')).toEqual([
      'sale_id',
      // Programarea de test drive stă lângă vânzare: amândouă spun DIN CE vine
      // documentul, iar amândouă se aleg pe pasul „Părți".
      'test_drive_id',
      'customer_id',
      'car_id',
      'assigned_agent_id',
    ]);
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
    expect(issue({ ...baza, discount: 500 }, 'discount')).toBeNull();
  });

  it('reducerea EGALĂ cu lista e respinsă — ar lăsa prețul final la 0', () => {
    // Schimbare de comportament, 2026-07-28. Înainte trecea: verificarea „prețul
    // > 0" stătea pe `sale_price`, iar sarcina de test îl punea pe 15.000, deşi
    // `listă − reducere` dădea 0 — nimic nu compara cele două. De când finalul se
    // CALCULEAZĂ, cazul ăsta tipăreşte „0 EUR" pe hârtia clientului, exact ce
    // regula voia să prevină.
    const baza = { document_type: 'oferta', ...parti, list_price: 15000 };
    expect(issue({ ...baza, discount: 15000 }, 'discount')).not.toBeNull();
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

/**
 * Eroarea de preţ trebuie să aterizeze pe un câmp CARE EXISTĂ pe ecran.
 *
 * `sale_price` nu e un câmp: de pe 27 iulie 2026 preţul final se CALCULEAZĂ
 * (`listă − reducere`) în `DateTab` şi se scrie cu `form.setValue`. Nu există
 * niciun `<input name="sale_price">`. O eroare pusă acolo n-avea deci unde să
 * apară: formularul refuza să trimită, se muta pe pasul „Date", şi nimic nu se
 * evidenţia — butonul „Creează Document" părea pur şi simplu mort.
 *
 * Se declanşa exact când maşina n-are preţ de listă: `finalPrice` rămâne `null`,
 * `sale_price` nu se scrie niciodată. Măsurat 2026-07-28: 16 din 78 de maşini
 * n-au preţ de listă, deci cazul e frecvent, nu teoretic.
 */
describe('preţul lipsă se raportează pe câmpul pe care omul îl poate corecta', () => {
  const bazaOferta = {
    document_type: 'oferta',
    customer_id: '11111111-1111-4111-8111-111111111111',
    car_id: '22222222-2222-4222-8222-222222222222',
  };

  it('fără preţ de listă, eroarea e pe `list_price`, nu pe `sale_price`', () => {
    const rezultat = documentFormSchema.safeParse(bazaOferta);
    expect(rezultat.success).toBe(false);
    if (rezultat.success) return;

    const caiErori = rezultat.error.issues.map((i) => i.path.join('.'));
    expect(caiErori).toContain('list_price');
    expect(caiErori).not.toContain('sale_price');
  });

  it('mesajul spune ce să facă, nu doar că e greşit', () => {
    const rezultat = documentFormSchema.safeParse(bazaOferta);
    if (rezultat.success) throw new Error('trebuia să pice');
    const eroare = rezultat.error.issues.find((i) => i.path.join('.') === 'list_price');
    expect(String(eroare?.message)).toMatch(/preţul de listă|prețul de listă/i);
  });

  it('când reducerea înghite tot preţul, eroarea e pe `discount`', () => {
    const rezultat = documentFormSchema.safeParse({
      ...bazaOferta,
      list_price: 10000,
      discount: 10000,
      sale_price: 0,
    });
    expect(rezultat.success).toBe(false);
    if (rezultat.success) return;
    const caiErori = rezultat.error.issues.map((i) => i.path.join('.'));
    expect(caiErori).toContain('discount');
    expect(caiErori).not.toContain('sale_price');
  });

  it('un document valid trece în continuare', () => {
    const rezultat = documentFormSchema.safeParse({
      ...bazaOferta,
      list_price: 10000,
      discount: 1000,
      sale_price: 9000,
    });
    expect(rezultat.success).toBe(true);
  });

  it('nicio eroare din schemă nu ţinteşte un câmp nerandat', () => {
    // `sale_price` e singurul câmp din schemă fără input propriu. Testul e o
    // plasă generală: dacă cineva adaugă mâine o validare pe el, cade aici, nu
    // în producţie pe un buton mut.
    const cazuri = [
      bazaOferta,
      { ...bazaOferta, list_price: 10000, discount: 10000 },
      { ...bazaOferta, list_price: 10000, discount: 99999 },
      { ...bazaOferta, list_price: 10000, sale_price: 9000, down_payment: 99999 },
    ];
    for (const caz of cazuri) {
      const rezultat = documentFormSchema.safeParse(caz);
      if (rezultat.success) continue;
      const caiErori = rezultat.error.issues.map((i) => i.path.join('.'));
      expect(caiErori, `caz: ${JSON.stringify(caz)}`).not.toContain('sale_price');
    }
  });
});

// =============================================================================
// 🟥 Acordul de test drive se naşte dintr-o PROGRAMARE (22 aug 2026)
//
// Ce se vedea: acordul se tipărea din client + mașină, tastate separat, iar
// programarea din agendă nu ştia nimic despre hârtie. Măsurat în bază: 33 de
// programări, 49 de acorduri, ZERO legături între ele — nu se putea spune care
// hârtie e a cărei plimbări.
//
// Ownerul: „nu poţi genera acord test drive fără să ai intrare de test drive."
// Aceeaşi regulă e şi în bază (`contracts_acordul_nou_are_programare`), fiindcă
// o regulă care trăieşte doar în formular e o sugestie pentru cine intră pe uşa
// din faţă.
// =============================================================================

describe('acordul de test drive cere programarea', () => {
  const acord = (extra: Record<string, unknown> = {}) => ({
    document_type: 'test_drive',
    customer_id: 'c-1',
    car_id: 'm-1',
    test_drive_date: '2026-08-25T10:00',
    ...extra,
  });

  it('🟥 fără `test_drive_id`, formularul nu trece', () => {
    const result = documentFormSchema.safeParse(acord());

    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === 'test_drive_id');
      expect(issue?.message).toContain('Alege programarea de test drive');
    }
  });

  it('cu programarea aleasă, trece', () => {
    expect(documentFormSchema.safeParse(acord({ test_drive_id: 'td-1' })).success).toBe(true);
  });

  it('un şir gol nu ţine loc de programare', () => {
    /* `''` e ce scrie `emptyValues` la deschiderea formularului. Dacă ar trece,
       poarta s-ar deschide singură la fiecare acord nou. */
    const result = documentFormSchema.safeParse(acord({ test_drive_id: '' }));
    expect(result.success).toBe(false);
  });

  it('celelalte tipuri de document NU cer programare', () => {
    /* Poarta e doar pe acord. O ofertă sau un contract cadru n-au nicio treabă
       cu agenda de test drive-uri, iar dacă le-am cere-o, n-ar mai putea fi
       făcute deloc. */
    const oferta = documentFormSchema.safeParse({
      document_type: 'oferta',
      customer_id: 'c-1',
      car_id: 'm-1',
      list_price: 10_000,
      sale_price: 10_000,
    });
    expect(oferta.success).toBe(true);
  });

  it('eroarea aterizează pe pasul „Părți", unde e selectorul', () => {
    /* Butonul de trimitere stă pe ultimul pas. O eroare fără pas ar face
       butonul să pară mort — exact defectul reparat pe 25 iulie. */
    expect(TAB_BY_FIELD.test_drive_id).toBe('parti');
    expect(fieldsForTab('parti')).toContain('test_drive_id');
    expect(getTabWithFirstError({ test_drive_id: {} })).toBe('parti');
  });
});
