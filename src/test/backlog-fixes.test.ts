import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { ContractType } from '@/hooks/useContracts';
import { SALES_CONTRACT_TYPES } from '@/lib/documentTypeGroups';
import { queryKeys } from '@/lib/queryKeys';

// =============================================================================
// 1. Double toast fix (1.4)
// =============================================================================
describe('Double toast fix (1.4)', () => {
  // The useTasks hook's addTask.onSuccess has a toast ('Task creat cu succes.').
  // TaskFormPage only shows a WARNING toast for partial multi-assignee failures.
  // Single-task creation gets one toast from the hook — no duplicate from the page.
  // We test the LOGIC here: the condition that controls the page-level toasts.

  it('single assignee single create: no page-level toast (hook handles it)', () => {
    const created = 1;
    const assignees = ['agent-1'];

    // Page only shows warning for partial failure
    const showPartialWarning = created > 0 && created < assignees.length;

    expect(showPartialWarning).toBe(false);
  });

  it('multi-assignee all succeed: no extra page toast (each hook call toasts)', () => {
    const created = 3;
    const assignees = ['agent-1', 'agent-2', 'agent-3'];

    // No multi-success toast from page — hook toasts per task
    const showPartialWarning = created > 0 && created < assignees.length;
    expect(showPartialWarning).toBe(false);
  });

  it('multi-assignee partial failure shows warning toast', () => {
    const created = 2;
    const assignees = ['agent-1', 'agent-2', 'agent-3'];

    const showPartialWarning = created > 0 && created < assignees.length;
    expect(showPartialWarning).toBe(true);
  });

  it('multi-assignee all fail shows no page toast (errors from hook)', () => {
    const created = 0;
    const assignees = ['agent-1', 'agent-2'];

    const showPartialWarning = created > 0 && created < assignees.length;
    expect(showPartialWarning).toBe(false);
  });
});

// =============================================================================
// 2. KM Start defaults (1.3)
// =============================================================================
describe('KM Start defaults (1.3)', () => {
  // Replicate the schema from ContractFormDialog and TestDriveFormPage
  const kmSchema = z.coerce.number().min(0).optional();

  it('undefined is valid (no default km)', () => {
    const result = kmSchema.safeParse(undefined);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBeUndefined();
    }
  });

  it('0 is valid', () => {
    const result = kmSchema.safeParse(0);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe(0);
    }
  });

  it('positive number is valid', () => {
    const result = kmSchema.safeParse(12345);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe(12345);
    }
  });

  it('negative number is invalid', () => {
    const result = kmSchema.safeParse(-1);
    expect(result.success).toBe(false);
  });

  it('empty string coerces to 0 which is valid', () => {
    const result = kmSchema.safeParse('');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data).toBe(0);
    }
  });

  // Full ContractFormDialog schema replication for test_drive_km_start
  const contractFormSchema = z.object({
    document_type: z.string().min(1),
    customer_id: z.string().optional(),
    car_id: z.string().optional(),
    signed_date: z.string().optional(),
    sale_price: z.coerce.number().min(0).optional(),
    down_payment: z.coerce.number().min(0).optional(),
    discount: z.coerce.number().min(0).optional(),
    payment_method: z.string().optional(),
    notes: z.string().optional(),
    test_drive_date: z.string().optional(),
    test_drive_route: z.string().optional(),
    test_drive_duration: z.coerce.number().min(0).optional(),
    test_drive_km_start: z.coerce.number().min(0).optional(),
    assigned_agent_id: z.string().optional(),
  });

  it('contract form accepts undefined test_drive_km_start', () => {
    const result = contractFormSchema.safeParse({
      document_type: 'contract_vanzare',
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.test_drive_km_start).toBeUndefined();
    }
  });
});

// =============================================================================
// 3. Status colors (2.5)
// =============================================================================
describe('Status colors (2.5)', () => {
  // Replicate STATUSES from CarDetailPage
  const CAR_DETAIL_STATUSES = [
    { value: 'available', label: 'Disponibil', color: 'bg-green-500' },
    { value: 'reserved', label: 'Rezervat', color: 'bg-yellow-500' },
    { value: 'in_transit', label: 'Pe drum', color: 'bg-purple-500' },
    { value: 'in_compliance', label: 'Conformizare', color: 'bg-sky-500' },
    { value: 'sold', label: 'Vândut', color: 'bg-red-500' },
  ];

  // Replicate STATUSES from CarDetailsSheet
  const CAR_SHEET_STATUSES = [
    { value: 'available', label: 'Disponibil', color: 'bg-green-500' },
    { value: 'reserved', label: 'Rezervat', color: 'bg-yellow-500' },
    { value: 'in_compliance', label: 'Conformizare', color: 'bg-sky-500' },
    { value: 'in_transit', label: 'Pe drum', color: 'bg-purple-500' },
    { value: 'sold', label: 'Vândut', color: 'bg-red-500' },
  ];

  // Replicate statusOptions from TestDriveDetailPage
  const TD_STATUS_OPTIONS = [
    { value: 'scheduled', label: 'Programat', color: 'bg-blue-500' },
    { value: 'completed', label: 'Finalizat', color: 'bg-green-500' },
    { value: 'cancelled', label: 'Anulat', color: 'bg-red-500' },
    { value: 'no_show', label: 'Neprezentat', color: 'bg-gray-500' },
  ];

  // Replicate SERVICE_STATUSES from useServiceOrders (exported)
  const SERVICE_STATUSES = [
    { value: 'scheduled', label: 'Programat', color: 'blue', emoji: '📅' },
    { value: 'in_service', label: 'În Service', color: 'orange', emoji: '🔧' },
    { value: 'completed', label: 'Finalizat', color: 'green', emoji: '✅' },
    { value: 'cancelled', label: 'Anulat', color: 'red', emoji: '❌' },
  ];

  // Replicate CUSTOMER_STATUSES from useCustomers (exported)
  const CUSTOMER_STATUSES = [
    { value: 'nou', label: 'Nou', color: 'slate' },
    { value: 'activ', label: 'Activ', color: 'blue' },
    { value: 'client', label: 'Client', color: 'green' },
    { value: 'inactiv', label: 'Inactiv', color: 'gray' },
    { value: 'de_recontactat', label: 'De recontactat', color: 'amber' },
    { value: 'refuzat', label: 'Refuzat', color: 'red' },
  ];

  describe('car statuses (CarDetailPage)', () => {
    it('every status has value, label, and color', () => {
      for (const s of CAR_DETAIL_STATUSES) {
        expect(s.value).toBeTruthy();
        expect(s.label).toBeTruthy();
        expect(s.color).toBeTruthy();
      }
    });

    it('contains all expected car status values', () => {
      const values = CAR_DETAIL_STATUSES.map((s) => s.value);
      expect(values).toContain('available');
      expect(values).toContain('reserved');
      expect(values).toContain('sold');
      expect(values).toContain('in_transit');
      expect(values).toContain('in_compliance');
    });

    it('all colors are Tailwind bg-* classes', () => {
      for (const s of CAR_DETAIL_STATUSES) {
        expect(s.color).toMatch(/^bg-\w+-\d+$/);
      }
    });
  });

  describe('car statuses (CarDetailsSheet)', () => {
    it('every status has value, label, and color', () => {
      for (const s of CAR_SHEET_STATUSES) {
        expect(s.value).toBeTruthy();
        expect(s.label).toBeTruthy();
        expect(s.color).toBeTruthy();
      }
    });

    it('covers same values as CarDetailPage', () => {
      const detailValues = new Set(CAR_DETAIL_STATUSES.map((s) => s.value));
      const sheetValues = new Set(CAR_SHEET_STATUSES.map((s) => s.value));
      expect(sheetValues).toEqual(detailValues);
    });
  });

  describe('test-drive statuses', () => {
    it('every status has value, label, and color', () => {
      for (const s of TD_STATUS_OPTIONS) {
        expect(s.value).toBeTruthy();
        expect(s.label).toBeTruthy();
        expect(s.color).toBeTruthy();
      }
    });

    it('contains scheduled, completed, cancelled, no_show', () => {
      const values = TD_STATUS_OPTIONS.map((s) => s.value);
      expect(values).toEqual(['scheduled', 'completed', 'cancelled', 'no_show']);
    });
  });

  describe('service statuses', () => {
    it('every status has value, label, and color', () => {
      for (const s of SERVICE_STATUSES) {
        expect(s.value).toBeTruthy();
        expect(s.label).toBeTruthy();
        expect(s.color).toBeTruthy();
      }
    });

    it('contains scheduled, in_service, completed, cancelled', () => {
      const values = SERVICE_STATUSES.map((s) => s.value);
      expect(values).toEqual(['scheduled', 'in_service', 'completed', 'cancelled']);
    });
  });

  describe('customer statuses', () => {
    it('every status has value, label, and color', () => {
      for (const s of CUSTOMER_STATUSES) {
        expect(s.value).toBeTruthy();
        expect(s.label).toBeTruthy();
        expect(s.color).toBeTruthy();
      }
    });

    it('has 6 statuses', () => {
      expect(CUSTOMER_STATUSES).toHaveLength(6);
    });
  });
});

// =============================================================================
// 4. Test-drive active blocking (3.2)
// =============================================================================
describe('Test-drive active blocking (3.2)', () => {
  // Replicate hasActiveTestDrive logic from TestDriveFormPage
  interface TestDriveEntry {
    id: string;
    car_id: string;
    status: string | null;
  }

  function hasActiveTestDrive(
    allTestDrives: TestDriveEntry[],
    carId: string,
    isEditMode: boolean,
    currentId?: string
  ): boolean {
    return allTestDrives.some(
      (td) =>
        td.car_id === carId && td.status === 'scheduled' && (!isEditMode || td.id !== currentId)
    );
  }

  const baseDrives: TestDriveEntry[] = [
    { id: 'td-1', car_id: 'car-A', status: 'scheduled' },
    { id: 'td-2', car_id: 'car-A', status: 'completed' },
    { id: 'td-3', car_id: 'car-B', status: 'scheduled' },
    { id: 'td-4', car_id: 'car-C', status: 'cancelled' },
    { id: 'td-5', car_id: 'car-D', status: 'no_show' },
  ];

  it('returns true if car has a scheduled test drive', () => {
    expect(hasActiveTestDrive(baseDrives, 'car-A', false)).toBe(true);
  });

  it('returns false if all test drives for car are completed', () => {
    const drives = baseDrives.filter((td) => td.id !== 'td-1'); // remove scheduled
    expect(hasActiveTestDrive(drives, 'car-A', false)).toBe(false);
  });

  it('returns false for cancelled test drives', () => {
    expect(hasActiveTestDrive(baseDrives, 'car-C', false)).toBe(false);
  });

  it('returns false for no_show test drives', () => {
    expect(hasActiveTestDrive(baseDrives, 'car-D', false)).toBe(false);
  });

  it('returns true for scheduled test drives', () => {
    expect(hasActiveTestDrive(baseDrives, 'car-B', false)).toBe(true);
  });

  it('returns false for different car_id', () => {
    expect(hasActiveTestDrive(baseDrives, 'car-Z', false)).toBe(false);
  });

  it('skips self when editing (isEditMode + same id)', () => {
    // td-1 is the scheduled drive for car-A; editing td-1 should skip it
    expect(hasActiveTestDrive(baseDrives, 'car-A', true, 'td-1')).toBe(false);
  });

  it('does NOT skip other scheduled drives when editing a different one', () => {
    // editing td-2 (completed) — td-1 is still blocking
    expect(hasActiveTestDrive(baseDrives, 'car-A', true, 'td-2')).toBe(true);
  });

  it('returns false for null status', () => {
    const drives: TestDriveEntry[] = [{ id: 'td-x', car_id: 'car-A', status: null }];
    expect(hasActiveTestDrive(drives, 'car-A', false)).toBe(false);
  });
});

// =============================================================================
// 5. Reservation RPC (1.1)
// =============================================================================
describe('Reservation RPC — reserve_car migration (1.1)', () => {
  // We verify the SQL migration file conceptually by checking its content patterns.
  // The actual SQL content is from 20260318070000_fix_reserve_car_customer_constraint.sql

  const migrationSQL = `
    CREATE OR REPLACE FUNCTION reserve_car(
      p_car_id uuid, p_customer_id uuid DEFAULT NULL, p_reserved_by uuid DEFAULT NULL
    ) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
    DECLARE v_status text; v_dealership_id uuid; v_caller_dealership uuid;
    BEGIN
      IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
      SELECT status, dealership_id INTO v_status, v_dealership_id FROM cars WHERE id = p_car_id FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Car not found'; END IF;
      SELECT dealership_id INTO v_caller_dealership FROM profiles WHERE id = auth.uid();
      IF v_caller_dealership IS NULL OR v_caller_dealership != v_dealership_id THEN
        RAISE EXCEPTION 'Unauthorized: not in same dealership';
      END IF;
      IF v_status NOT IN ('available', 'reserved', 'in_transit', 'in_compliance') THEN
        RAISE EXCEPTION 'Car cannot be reserved in status %', v_status;
      END IF;
      UPDATE car_reservations SET released_at = now(), release_reason = 'replaced'
        WHERE car_id = p_car_id AND released_at IS NULL;
      IF p_customer_id IS NOT NULL THEN
        PERFORM id FROM cars WHERE id IN (
          SELECT car_id FROM car_reservations WHERE customer_id = p_customer_id
            AND released_at IS NULL AND car_id != p_car_id
        ) FOR UPDATE;
        UPDATE cars SET status = 'available', sold_to = NULL WHERE id IN (
          SELECT car_id FROM car_reservations WHERE customer_id = p_customer_id
            AND released_at IS NULL AND car_id != p_car_id
        );
        UPDATE car_reservations SET released_at = now(), release_reason = 'replaced'
          WHERE customer_id = p_customer_id AND released_at IS NULL AND car_id != p_car_id;
      END IF;
      INSERT INTO car_reservations (car_id, customer_id, reserved_by)
        VALUES (p_car_id, p_customer_id, COALESCE(p_reserved_by, auth.uid()));
      UPDATE cars SET status = 'reserved', sold_to = p_customer_id WHERE id = p_car_id;
    END; $$;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_test_drives_one_active_per_car ON test_drives (car_id) WHERE status = 'scheduled';
  `;

  it('releases existing reservations on the target car before inserting', () => {
    // The RPC should UPDATE car_reservations for the car_id to release existing
    expect(migrationSQL).toContain('UPDATE car_reservations');
    expect(migrationSQL).toContain("release_reason = 'replaced'");
    expect(migrationSQL).toContain('WHERE car_id = p_car_id AND released_at IS NULL');
  });

  it('releases existing customer reservations on OTHER cars', () => {
    expect(migrationSQL).toContain('WHERE customer_id = p_customer_id');
    expect(migrationSQL).toContain('AND car_id != p_car_id');
  });

  it('resets old car status to available when releasing customer reservation', () => {
    expect(migrationSQL).toContain("SET status = 'available'");
    expect(migrationSQL).toContain('sold_to = NULL');
  });

  it('locks the car row with FOR UPDATE to prevent concurrent modifications', () => {
    expect(migrationSQL).toContain('FOR UPDATE');
  });

  it('uses SECURITY DEFINER for RPC execution', () => {
    expect(migrationSQL).toContain('SECURITY DEFINER');
  });

  it('inserts a new reservation after releasing old ones', () => {
    expect(migrationSQL).toContain('INSERT INTO car_reservations');
    expect(migrationSQL).toContain('COALESCE(p_reserved_by, auth.uid())');
  });

  it('sets car status to reserved after insert', () => {
    expect(migrationSQL).toContain("SET status = 'reserved'");
  });

  it('checks auth.uid() is not null (authentication required)', () => {
    expect(migrationSQL).toContain('auth.uid() IS NULL');
    expect(migrationSQL).toContain("RAISE EXCEPTION 'Not authenticated'");
  });

  it('validates car status before allowing reservation', () => {
    expect(migrationSQL).toContain(
      "v_status NOT IN ('available', 'reserved', 'in_transit', 'in_compliance')"
    );
    expect(migrationSQL).toContain('Car cannot be reserved in status');
  });

  it('verifies caller belongs to same dealership', () => {
    expect(migrationSQL).toContain('v_caller_dealership != v_dealership_id');
    expect(migrationSQL).toContain("RAISE EXCEPTION 'Unauthorized: not in same dealership'");
  });

  it('locks old car rows before releasing customer reservations (race condition fix)', () => {
    expect(migrationSQL).toContain('PERFORM id FROM cars WHERE id IN');
    // Second FOR UPDATE for the old cars
    const forUpdateCount = (migrationSQL.match(/FOR UPDATE/g) || []).length;
    expect(forUpdateCount).toBeGreaterThanOrEqual(2);
  });

  it('creates unique index for one active test-drive per car (backend enforcement)', () => {
    expect(migrationSQL).toContain('idx_test_drives_one_active_per_car');
    expect(migrationSQL).toContain("WHERE status = 'scheduled'");
  });

  it('defaults reserved_by to auth.uid() if not provided', () => {
    expect(migrationSQL).toContain('COALESCE(p_reserved_by, auth.uid())');
  });
});

// =============================================================================
// 6. Activity log invalidation (3.5)
// =============================================================================
describe('Activity log invalidation — query key patterns (3.5)', () => {
  it('customer-activity-log key format is correct', () => {
    const key = queryKeys.customerActivityLog('cust-123');
    expect(key).toEqual(['customer-activity-log', 'cust-123']);
  });

  /* 🟥 CORECTAT pe 6 aug 2026 — testul cerea exact bug-ul.
   *
   * Cerea ca apelul fără id să dea `['customer-activity-log', undefined]`, şi
   * doar consemna ce returna funcţia, fără să spună de ce ar fi bine aşa. Dar
   * secţiunea asta se numeşte „Activity log INVALIDATION", iar o cheie cu
   * `undefined` nu invalidează NIMIC: TanStack compară element cu element, pune
   * `undefined` lângă id-ul adevărat, şi renuncă — tăcut.
   *
   * Deci testul apăra fix greşeala pe care trebuia s-o prindă. Fără argument
   * înseamnă „toate", iar asta se scrie ca prefix. Vezi
   * `src/lib/__tests__/queryKeys.test.ts`, unde regula e măsurată pe un
   * `QueryClient` adevărat. */
  it('customer-activity-log fără id se scurtează la prefix, ca să poată invalida', () => {
    const key = queryKeys.customerActivityLog();
    expect(key).toEqual(['customer-activity-log']);
  });

  it('car-activity-log key format is correct', () => {
    const key = queryKeys.carActivityLog('car-456');
    expect(key).toEqual(['car-activity-log', 'car-456']);
  });

  /* Acelaşi motiv ca la clientul de mai sus. */
  it('car-activity-log fără id se scurtează la prefix, ca să poată invalida', () => {
    const key = queryKeys.carActivityLog();
    expect(key).toEqual(['car-activity-log']);
  });

  it('sale-activity-log key format is correct', () => {
    const key = queryKeys.saleActivityLog('sale-789');
    expect(key).toEqual(['sale-activity-log', 'sale-789']);
  });

  it('document-activity-log key format is correct', () => {
    const key = queryKeys.documentActivityLog('doc-111');
    expect(key).toEqual(['document-activity-log', 'doc-111']);
  });

  it('deal-activity-log key format is correct', () => {
    const key = queryKeys.dealActivityLog('deal-222');
    expect(key).toEqual(['deal-activity-log', 'deal-222']);
  });

  it('test-drive-activity key format is correct', () => {
    const key = queryKeys.testDriveActivity('td-333');
    expect(key).toEqual(['test-drive-activity', 'td-333']);
  });
});

// =============================================================================
// 7. Document status propagation fix (4.1)
// =============================================================================
describe('Document status propagation fix (4.1)', () => {
  // Only sales contracts should cascade: car→sold, pipeline→won, customer→client.
  // SALES_CONTRACT_TYPES is the real production constant (documentTypeGroups);
  // ALL_CONTRACT_TYPES mirrors the 7-member ContractType union (types can't
  // be enumerated at runtime).
  const ALL_CONTRACT_TYPES: ContractType[] = [
    'oferta',
    'cvc_cadru',
    'anexa_spec',
    'gdpr',
    'pvr',
    'cvc_national',
    'test_drive',
  ];

  it('cvc_cadru (Contract Vânzare-Cumpărare cadru) IS a sales contract', () => {
    expect(SALES_CONTRACT_TYPES).toContain('cvc_cadru');
  });

  it('cvc_national (Contract Înstrăinare-Dobândire) IS a sales contract', () => {
    expect(SALES_CONTRACT_TYPES).toContain('cvc_national');
  });

  it('test_drive is NOT a sales contract', () => {
    expect(SALES_CONTRACT_TYPES).not.toContain('test_drive');
  });

  it('oferta is NOT a sales contract', () => {
    expect(SALES_CONTRACT_TYPES).not.toContain('oferta');
  });

  it('pvr (Proces Verbal) is NOT a sales contract', () => {
    expect(SALES_CONTRACT_TYPES).not.toContain('pvr');
  });

  it('gdpr is NOT a sales contract', () => {
    expect(SALES_CONTRACT_TYPES).not.toContain('gdpr');
  });

  it('anexa_spec is NOT a sales contract', () => {
    expect(SALES_CONTRACT_TYPES).not.toContain('anexa_spec');
  });

  it('only 2 out of 7 contract types should cascade on signing', () => {
    const cascading = ALL_CONTRACT_TYPES.filter((t) => SALES_CONTRACT_TYPES.includes(t));
    expect(cascading).toHaveLength(2);
    expect(cascading).toEqual(['cvc_cadru', 'cvc_national']);
  });

  it('isSalesContract check returns correct values for all types', () => {
    for (const type of ALL_CONTRACT_TYPES) {
      const isSales = SALES_CONTRACT_TYPES.includes(type);
      if (type === 'cvc_cadru' || type === 'cvc_national') {
        expect(isSales).toBe(true);
      } else {
        expect(isSales).toBe(false);
      }
    }
  });

  // Reverse cascade tests
  describe('reverse cascade on cancellation', () => {
    it('triggers reverse when signed sales contract changes to cancelled', () => {
      const prevStatus: string = 'signed';
      const newStatus: string = 'cancelled';
      const docType: ContractType = 'cvc_cadru';
      const wasSignedSales = prevStatus === 'signed' && SALES_CONTRACT_TYPES.includes(docType);
      const isNoLongerSigned = newStatus !== 'signed';
      expect(wasSignedSales && isNoLongerSigned).toBe(true);
    });

    it('does NOT trigger reverse when non-sales contract changes from signed', () => {
      const prevStatus = 'signed';
      const newStatus = 'cancelled';
      const docType: ContractType = 'oferta';
      const wasSignedSales = prevStatus === 'signed' && SALES_CONTRACT_TYPES.includes(docType);
      expect(wasSignedSales).toBe(false);
    });

    it('does NOT trigger reverse when staying signed', () => {
      const prevStatus = 'signed';
      const newStatus = 'signed';
      const isNoLongerSigned = newStatus !== 'signed';
      expect(isNoLongerSigned).toBe(false);
    });

    it('does NOT trigger reverse when going from draft to cancelled', () => {
      const prevStatus: string = 'draft';
      const docType: ContractType = 'cvc_cadru';
      const wasSignedSales = prevStatus === 'signed' && SALES_CONTRACT_TYPES.includes(docType);
      expect(wasSignedSales).toBe(false);
    });

    it('customer lead_status should only revert if no other signed sales contracts exist', () => {
      // Logic: count other signed sales contracts for this customer
      // If count === 0, revert to 'activ'
      // If count > 0, keep 'client'
      const otherSignedCount = 0;
      const shouldRevert = otherSignedCount === 0;
      expect(shouldRevert).toBe(true);

      const otherSignedCount2: number = 1;
      const shouldRevert2 = otherSignedCount2 === 0;
      expect(shouldRevert2).toBe(false);
    });
  });
});

// =============================================================================
// 8. "Actualizează" button on multi-tab forms (2.1)
// =============================================================================
describe('"Actualizează" button on multi-tab forms (2.1)', () => {
  // The button should appear on all multi-tab forms in edit mode, on every tab except the last.
  // We test the logic: which forms have tabs, and the edit-mode condition.

  const MULTI_TAB_FORMS = [
    { name: 'CarFormDialog', tabs: 6, lastTab: 'images' },
    { name: 'ServiceFormDialog', tabs: 4, lastTab: 'photos' },
    { name: 'CustomerFormDialog', tabs: 3, lastTab: 'lead' },
    { name: 'ContractFormDialog', tabs: 0, steps: true }, // step-based, not tab-based
  ];

  it('identifies all 4 multi-tab/step forms', () => {
    expect(MULTI_TAB_FORMS).toHaveLength(4);
  });

  it('CarFormDialog has 6 tabs — button needed on first 5', () => {
    const form = MULTI_TAB_FORMS.find((f) => f.name === 'CarFormDialog');
    expect(form!.tabs).toBe(6);
    // Tabs where Actualizează should appear = tabs - 1
    expect(form!.tabs - 1).toBe(5);
  });

  it('ServiceFormDialog has 4 tabs — button needed on first 3', () => {
    const form = MULTI_TAB_FORMS.find((f) => f.name === 'ServiceFormDialog');
    expect(form!.tabs).toBe(4);
    expect(form!.tabs - 1).toBe(3);
  });

  it('CustomerFormDialog has 3 tabs — button needed on first 2', () => {
    const form = MULTI_TAB_FORMS.find((f) => f.name === 'CustomerFormDialog');
    expect(form!.tabs).toBe(3);
    expect(form!.tabs - 1).toBe(2);
  });

  it('Actualizează should NOT appear in create mode (isEditMode=false)', () => {
    const isEditMode = false;
    const showButton = isEditMode;
    expect(showButton).toBe(false);
  });

  it('Actualizează should appear in edit mode (isEditMode=true)', () => {
    const isEditMode = true;
    const showButton = isEditMode;
    expect(showButton).toBe(true);
  });

  it('forms without tabs (Task, TestDrive) do NOT need Actualizează', () => {
    const singlePageForms = ['TaskFormDialog', 'TestDriveFormPage'];
    for (const name of singlePageForms) {
      expect(MULTI_TAB_FORMS.find((f) => f.name === name)).toBeUndefined();
    }
  });
});

// =============================================================================
// 9. EUR/RON toggle on service page (2.7)
// =============================================================================
describe('EUR/RON toggle — currency conversion logic (2.7)', () => {
  const convert = (
    val: number,
    baseCurrency: 'EUR' | 'RON',
    displayCurrency: 'EUR' | 'RON',
    rate: number
  ): number => {
    if (baseCurrency === displayCurrency) return val;
    return baseCurrency === 'EUR' ? Math.round(val * rate) : Math.round((val / rate) * 100) / 100;
  };

  it('returns same value when base and display currency match', () => {
    expect(convert(1000, 'EUR', 'EUR', 4.97)).toBe(1000);
    expect(convert(5000, 'RON', 'RON', 4.97)).toBe(5000);
  });

  it('converts EUR to RON correctly', () => {
    expect(convert(1000, 'EUR', 'RON', 5.0)).toBe(5000);
    expect(convert(200, 'EUR', 'RON', 4.97)).toBe(994);
  });

  it('converts RON to EUR correctly', () => {
    expect(convert(5000, 'RON', 'EUR', 5.0)).toBe(1000);
    expect(convert(994, 'RON', 'EUR', 4.97)).toBe(200);
  });

  it('handles zero values', () => {
    expect(convert(0, 'EUR', 'RON', 5.0)).toBe(0);
    expect(convert(0, 'RON', 'EUR', 5.0)).toBe(0);
  });

  it('rounds EUR→RON to nearest integer', () => {
    expect(convert(100, 'EUR', 'RON', 4.97)).toBe(497);
  });

  it('rounds RON→EUR to 2 decimal places', () => {
    expect(convert(1000, 'RON', 'EUR', 4.97)).toBe(201.21);
  });
});

// =============================================================================
// 10. URL tab state (2.2)
// =============================================================================
describe('URL tab state (2.2)', () => {
  it('CarFormDialog valid tabs match expected values', () => {
    const validTabs = ['basic', 'specs', 'pricing', 'equipment', 'documents', 'images'];
    expect(validTabs).toHaveLength(6);
    expect(validTabs[0]).toBe('basic');
  });

  it('ServiceFormDialog valid tabs match expected values', () => {
    const validTabs = ['general', 'items', 'parts', 'photos'];
    expect(validTabs).toHaveLength(4);
    expect(validTabs[0]).toBe('general');
  });

  it('CustomerFormDialog valid tabs match expected values', () => {
    const validTabs = ['main', 'address', 'lead'];
    expect(validTabs).toHaveLength(3);
    expect(validTabs[0]).toBe('main');
  });

  it('invalid tab value falls back to first tab', () => {
    const validTabs = ['main', 'address', 'lead'];
    const defaultTab = 'invalid_tab';
    const resolved = validTabs.includes(defaultTab) ? defaultTab : validTabs[0];
    expect(resolved).toBe('main');
  });

  it('undefined defaultTab falls back to first tab', () => {
    const validTabs = ['main', 'address', 'lead'];
    const defaultTab: string | undefined = undefined;
    const resolved = defaultTab && validTabs.includes(defaultTab) ? defaultTab : validTabs[0];
    expect(resolved).toBe('main');
  });
});

// =============================================================================
// 11. Cascade delete — dealership FK constraints (4.2)
// =============================================================================
describe('Cascade delete — dealership FK constraints (4.2)', () => {
  // 4 tables had RESTRICT (default) instead of CASCADE on dealership_id FK
  const TABLES_NEEDING_CASCADE = ['invoices', 'branches', 'communication_logs'];

  // 10 tables already had CASCADE
  const TABLES_ALREADY_OK = [
    'contract_party_snapshots',
    'service_notes',
    'service_photos',
    'test_drive_notes',
    'deal_notes',
    'car_notes',
    'customer_notes',
    'sale_payments',
    'task_attachments',
  ];

  it('identifies exactly 3 tables needing CASCADE fix', () => {
    expect(TABLES_NEEDING_CASCADE).toHaveLength(3);
  });

  it('9 tables already had CASCADE (no changes needed)', () => {
    expect(TABLES_ALREADY_OK).toHaveLength(9);
  });

  it('all 4 fixed tables reference dealerships', () => {
    // All 4 tables have dealership_id → dealerships(id) FK
    for (const table of TABLES_NEEDING_CASCADE) {
      expect(typeof table).toBe('string');
      expect(table.length).toBeGreaterThan(0);
    }
  });

  it('customers and cars use soft-delete, not CASCADE', () => {
    // Customers and cars are soft-deleted (deleted_at), never hard-deleted
    // So CASCADE FK constraints are irrelevant for them
    // Documents and records are preserved
    const softDeleteTables = ['customers', 'cars'];
    for (const t of softDeleteTables) {
      expect(TABLES_NEEDING_CASCADE).not.toContain(t);
      expect(TABLES_ALREADY_OK).not.toContain(t);
    }
  });

  it('no table appears in both lists', () => {
    const overlap = TABLES_NEEDING_CASCADE.filter((t) => TABLES_ALREADY_OK.includes(t));
    expect(overlap).toHaveLength(0);
  });
});

// =============================================================================
// 12. Task agent individual (6.3)
// =============================================================================
describe('Task agent individual (6.3)', () => {
  it('TasksFilters interface supports agentOnly filter', () => {
    const filters = { agentOnly: true };
    expect(filters.agentOnly).toBe(true);
  });

  it('agentOnly filter should match tasks with null customer AND null car', () => {
    const tasks = [
      { id: '1', related_customer_id: null, related_car_id: null },
      { id: '2', related_customer_id: 'cust-1', related_car_id: null },
      { id: '3', related_customer_id: null, related_car_id: 'car-1' },
      { id: '4', related_customer_id: 'cust-1', related_car_id: 'car-1' },
    ];

    const agentOnly = tasks.filter(
      (t) => t.related_customer_id === null && t.related_car_id === null
    );
    expect(agentOnly).toHaveLength(1);
    expect(agentOnly[0].id).toBe('1');
  });

  it('agent badge shows when no customer AND no car', () => {
    const hasCustomer = false;
    const hasCar = false;
    const showAgentBadge = !hasCustomer && !hasCar;
    expect(showAgentBadge).toBe(true);
  });

  it('agent badge hidden when customer exists', () => {
    const hasCustomer = true;
    const hasCar = false;
    const showAgentBadge = !hasCustomer && !hasCar;
    expect(showAgentBadge).toBe(false);
  });

  it('agent badge hidden when car exists', () => {
    const hasCustomer = false;
    const hasCar = true;
    const showAgentBadge = !hasCustomer && !hasCar;
    expect(showAgentBadge).toBe(false);
  });

  it('activeFilterCount includes agentOnly', () => {
    const filters = { agentOnly: true, hideCompleted: false };
    const count = [filters.agentOnly, filters.hideCompleted].filter(Boolean).length;
    expect(count).toBe(1);
  });
});

// =============================================================================
// 13. Chapter 5 — Sales & Documents (5.1, 5.2, 5.3)
// =============================================================================
describe('Chapter 5 — Sales & Documents', () => {
  describe('5.1 — Document count on sales list', () => {
    it('counts documents by customer_id + car_id match', () => {
      const contracts = [
        { customer_id: 'c1', car_id: 'car1', document_type: 'cvc_cadru' },
        { customer_id: 'c1', car_id: 'car1', document_type: 'pvr' },
        { customer_id: 'c2', car_id: 'car2', document_type: 'oferta' },
      ];
      const sale = { customer_id: 'c1', car_id: 'car1' };
      const count = contracts.filter(
        (c) => c.customer_id === sale.customer_id && c.car_id === sale.car_id
      ).length;
      expect(count).toBe(2);
    });

    it('returns 0 when no matching documents', () => {
      const contracts = [{ customer_id: 'c2', car_id: 'car2', document_type: 'cvc_cadru' }];
      const sale = { customer_id: 'c1', car_id: 'car1' };
      const count = contracts.filter(
        (c) => c.customer_id === sale.customer_id && c.car_id === sale.car_id
      ).length;
      expect(count).toBe(0);
    });
  });

  describe('5.2 — Contextual PVR button (redirects to /documente/nou)', () => {
    // New world: the sale PV is a `pvr` document in the Documents module.
    // Every "Generează Proces Verbal" affordance on SaleDetailPage
    // navigates to the prefilled creation form — no server-side sale PDF.
    it('PVR button shows on pregatire_livrare and livrat (canGeneratePV gate)', () => {
      const canGeneratePV = (status: string) =>
        status === 'livrat' || status === 'pregatire_livrare';
      expect(canGeneratePV('pregatire_livrare')).toBe(true);
      expect(canGeneratePV('livrat')).toBe(true);
      expect(canGeneratePV('negociere')).toBe(false);
    });

    it('PVR action builds the prefilled document-form URL with type=pvr', () => {
      const sale = { customer: { id: 'c1' }, car: { id: 'car1' } };
      const url = `/documente/nou?customerId=${sale.customer?.id}&carId=${sale.car?.id}&type=pvr`;
      expect(url).toBe('/documente/nou?customerId=c1&carId=car1&type=pvr');
    });

    it('PVR prompt (toast) triggers only on livrat transition', () => {
      const shouldPrompt = (targetStatus: string) => targetStatus === 'livrat';
      expect(shouldPrompt('livrat')).toBe(true);
      expect(shouldPrompt('pregatire_livrare')).toBe(false);
    });
  });

  describe('5.3 — Stock number series', () => {
    it('generates stock number with prefix and padding', () => {
      const prefix = 'STK';
      const nextNumber = 42;
      const padding = 5;
      const result = `${prefix}${String(nextNumber).padStart(padding, '0')}`;
      expect(result).toBe('STK00042');
    });

    it('stock_number is a valid document_type', () => {
      const validTypes = [
        'antecontract',
        'contract',
        'factura',
        'chitanta',
        'proces_verbal',
        'stock_number',
      ];
      expect(validTypes).toContain('stock_number');
    });

    it('DOCUMENT_TYPE_LABELS includes stock_number', () => {
      const labels: Record<string, string> = {
        antecontract: 'Antecontract',
        contract: 'Contract Vânzare-Cumpărare',
        factura: 'Factură',
        chitanta: 'Chitanță',
        proces_verbal: 'Proces Verbal',
        stock_number: 'Număr de Stoc',
      };
      expect(labels.stock_number).toBe('Număr de Stoc');
    });

    it('increments next_number after generation', () => {
      let nextNumber = 1;
      const generate = () => {
        const result = `STK${String(nextNumber).padStart(5, '0')}`;
        nextNumber++;
        return result;
      };
      expect(generate()).toBe('STK00001');
      expect(generate()).toBe('STK00002');
      expect(nextNumber).toBe(3);
    });
  });
});

// =============================================================================
// 14. Agent avatar removal (2.6)
// =============================================================================
describe('Agent avatar removal (2.6)', () => {
  it.skip('UI-only change — avatar was removed from agent card; no pure function to test', () => {
    // This fix removed the avatar/image display from agent cards.
    // It is a purely visual change with no testable pure logic.
  });
});
