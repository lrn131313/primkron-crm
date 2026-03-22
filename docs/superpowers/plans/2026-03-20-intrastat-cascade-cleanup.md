# Intrastat History + Status Cascade RPC + cnp_cui Cleanup — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Three independent improvements: (1) save Intrastat report snapshots for audit trail, (2) move status cascade logic to atomic Supabase RPC with car→deal/customer propagation, (3) remove deprecated cnp_cui/representative_name columns.

**Architecture:** Each task is independent and can be implemented in parallel by separate agents. Task 1 adds a new table + hook + UI. Task 2 replaces ~200 lines of frontend cascade with 2 RPC functions. Task 3 is a cleanup refactor across ~25 files.

**Tech Stack:** Supabase (PostgreSQL, RLS, RPC), React, React Query, TypeScript, shadcn/ui

---

## File Structure

### Task 1 — Intrastat History
| Action | File | Responsibility |
|--------|------|---------------|
| Create | `supabase/migrations/20260320100000_create_intrastat_reports.sql` | Table + RLS + indexes |
| Create | `src/hooks/useIntrastatReports.ts` | CRUD hook for intrastat_reports |
| Modify | `src/components/reports/IntrastatReport.tsx` | Add save button + history list |
| Modify | `src/lib/queryKeys.ts` | Add `intrastatReports` key |

### Task 2 — Status Cascade RPC
| Action | File | Responsibility |
|--------|------|---------------|
| Create | `supabase/migrations/20260320200000_create_cascade_rpcs.sql` | 2 RPC functions + row locks |
| Create | `src/components/cars/SoldCascadeDialog.tsx` | Confirmation dialog for sold→other |
| Modify | `src/hooks/useContracts.ts:484-697` | Replace inline cascade with RPC calls |
| Modify | `src/hooks/useCars.ts:176-250` | Add cascade call on sold→other transition |
| Modify | `src/pages/cars/CarsIndex.tsx:149-205` | Wire SoldCascadeDialog |
| Modify | `src/pages/cars/CarDetailPageRoute.tsx:61-100` | Wire SoldCascadeDialog |

### Task 3 — cnp_cui Cleanup
| Action | File | Responsibility |
|--------|------|---------------|
| Create | `supabase/migrations/20260320300000_drop_legacy_columns.sql` | DROP cnp_cui + representative_name |
| Modify | `src/integrations/supabase/types.ts` | Regenerate (supabase gen types) |
| Modify | 8 hooks, 6 components, 6 pages, 2 libs, 4 tests | Remove fallback logic |

---

## Task 1: Intrastat Report History

### Task 1.1: Migration — intrastat_reports table

**Files:**
- Create: `supabase/migrations/20260320100000_create_intrastat_reports.sql`

- [ ] **Step 1: Write the migration**

```sql
-- Intrastat report snapshots for audit trail
CREATE TABLE public.intrastat_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
    created_by UUID NOT NULL REFERENCES auth.users(id),
    flow TEXT NOT NULL CHECK (flow IN ('introduceri', 'expedieri')),
    report_month TEXT, -- format: '2026-03' or NULL for custom range
    filter_country TEXT,
    row_count INTEGER NOT NULL DEFAULT 0,
    total_value NUMERIC,
    snapshot_data JSONB NOT NULL, -- IntrastatRow[] array
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_intrastat_reports_dealership ON public.intrastat_reports(dealership_id);
CREATE INDEX idx_intrastat_reports_created ON public.intrastat_reports(dealership_id, created_at DESC);

-- RLS
ALTER TABLE public.intrastat_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own dealership reports"
    ON public.intrastat_reports FOR SELECT
    USING (dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Users can insert own dealership reports"
    ON public.intrastat_reports FOR INSERT
    WITH CHECK (dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Users can delete own dealership reports"
    ON public.intrastat_reports FOR DELETE
    USING (dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

-- No UPDATE policy: reports are immutable snapshots
```

- [ ] **Step 2: Verify migration syntax**

Run: `cat supabase/migrations/20260320100000_create_intrastat_reports.sql | head -5`
Expected: File exists with correct header

### Task 1.2: Hook — useIntrastatReports

**Files:**
- Create: `src/hooks/useIntrastatReports.ts`
- Modify: `src/lib/queryKeys.ts` — add `intrastatReports` key

- [ ] **Step 1: Add query key to queryKeys.ts**

Add after line 173 (reportTopBrandsRpc):
```typescript
  intrastatReports: (dealershipId?: string) => ['intrastat-reports', dealershipId] as const,
```

- [ ] **Step 2: Create the hook**

```typescript
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

interface IntrastatReportRow {
  id: string;
  flow: string;
  report_month: string | null;
  filter_country: string | null;
  row_count: number;
  total_value: number | null;
  created_at: string;
  created_by: string;
}

interface SaveReportInput {
  flow: string;
  report_month: string | null;
  filter_country: string | null;
  row_count: number;
  total_value: number | null;
  snapshot_data: unknown[];
}

export function useIntrastatReports() {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;
  const queryClient = useQueryClient();

  const reportsQuery = useQuery({
    queryKey: queryKeys.intrastatReports(dealershipId),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('intrastat_reports')
        .select('id, flow, report_month, filter_country, row_count, total_value, created_at, created_by, snapshot_data')
        .eq('dealership_id', dealershipId!)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data as IntrastatReportRow[];
    },
    enabled: !!dealershipId,
  });

  const saveMutation = useMutation({
    mutationFn: async (input: SaveReportInput) => {
      if (!dealershipId || !profile?.id) throw new Error('Neautentificat');
      const { error } = await supabase.from('intrastat_reports').insert({
        dealership_id: dealershipId,
        created_by: profile.id,
        flow: input.flow,
        report_month: input.report_month,
        filter_country: input.filter_country,
        row_count: input.row_count,
        total_value: input.total_value,
        snapshot_data: input.snapshot_data,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.intrastatReports(dealershipId) });
      toast.success('Raport salvat');
    },
    onError: () => toast.error('Eroare la salvarea raportului'),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('intrastat_reports').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.intrastatReports(dealershipId) });
      toast.success('Raport șters');
    },
  });

  return {
    reports: reportsQuery.data ?? [],
    isLoading: reportsQuery.isLoading,
    saveReport: saveMutation.mutateAsync,
    isSaving: saveMutation.isPending,
    deleteReport: deleteMutation.mutateAsync,
  };
}
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: No errors in useIntrastatReports.ts

### Task 1.3: UI — Save button + History section

**Files:**
- Modify: `src/components/reports/IntrastatReport.tsx`

- [ ] **Step 1: Add imports and hook call**

Add to imports:
```typescript
import { Archive, Trash2 } from 'lucide-react';
import { useIntrastatReports } from '@/hooks/useIntrastatReports';
import { exportToCSV } from '@/lib/reportExport';
```

Inside the component, after `const [selectedCountry, ...]`:
```typescript
const { reports, saveReport, isSaving, deleteReport } = useIntrastatReports();
```

- [ ] **Step 2: Add handleSave function**

After `handleExport`:
```typescript
const handleSave = async () => {
  const totalValue = rows.reduce((sum, r) => sum + (Number(r.invoice_value) || 0), 0);
  await saveReport({
    flow,
    report_month: selectedMonth !== 'all' ? selectedMonth : null,
    filter_country: selectedCountry !== 'all' ? selectedCountry : null,
    row_count: rows.length,
    total_value: totalValue || null,
    snapshot_data: rows,
  });
};

const handleDownloadSnapshot = (report: typeof reports[0]) => {
  const snapshotRows = (report as any).snapshot_data as IntrastatRow[];
  if (!snapshotRows?.length) return;
  exportToCSV(
    snapshotRows,
    [
      { header: 'Dată transport', accessor: (r: IntrastatRow) => r.transport_date },
      { header: 'COD VIN', accessor: (r: IntrastatRow) => r.vin },
      { header: 'Marca', accessor: (r: IntrastatRow) => r.make },
      { header: 'Model', accessor: (r: IntrastatRow) => r.model },
      { header: 'DEALER', accessor: (r: IntrastatRow) => r.dealer },
      { header: 'Cod NC8', accessor: (r: IntrastatRow) => r.nc8_code },
      { header: 'Cilindree/CMC', accessor: (r: IntrastatRow) => r.engine_cc },
      { header: 'Putere/CP', accessor: (r: IntrastatRow) => r.horsepower },
      { header: 'Masa netă KG', accessor: (r: IntrastatRow) => r.net_weight_kg },
      { header: 'Combustibil', accessor: (r: IntrastatRow) => r.fuel_type },
      { header: 'Țara origine', accessor: (r: IntrastatRow) => r.country_origin },
      { header: 'Țara expediere', accessor: (r: IntrastatRow) => r.country_dispatch },
      { header: 'Valoare factură (lei)', accessor: (r: IntrastatRow) => r.invoice_value },
      { header: 'Natura tranzacției', accessor: (r: IntrastatRow) => r.transaction_nature },
      { header: 'Mod transport', accessor: (r: IntrastatRow) => r.transport_mode },
      { header: 'Condiții livrare', accessor: (r: IntrastatRow) => r.delivery_conditions },
      { header: 'Vânzător', accessor: (r: IntrastatRow) => r.seller },
    ],
    `raport_intrastat_${report.flow}_${report.report_month || 'all'}`
  );
};
```

- [ ] **Step 3: Add Save button next to Export button**

In the `exportButtons` JSX, after the Export button, add:
```tsx
<Button
  variant="outline"
  size="sm"
  className="rounded-md"
  onClick={handleSave}
  disabled={isSaving || rows.length === 0}
>
  <Archive className="h-4 w-4 mr-1" /> Salvează Raport
</Button>
```

- [ ] **Step 4: Add History section at the bottom of the component**

Before the closing `</div>` of the return, add:
```tsx
{reports.length > 0 && (
  <Card>
    <CardHeader className="pb-3">
      <CardTitle className="text-base">Rapoarte Salvate</CardTitle>
    </CardHeader>
    <CardContent>
      <div className="rounded-md border overflow-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 [&>th]:py-1.5 [&>th]:text-[12.5px]">
              <TableHead>Data</TableHead>
              <TableHead>Flux</TableHead>
              <TableHead>Luna</TableHead>
              <TableHead>Țara</TableHead>
              <TableHead className="text-right">Înregistrări</TableHead>
              <TableHead className="text-right">Valoare totală</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {reports.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="whitespace-nowrap">
                  {safeFormatDate(r.created_at, 'dd.MM.yyyy HH:mm')}
                </TableCell>
                <TableCell className="capitalize">{r.flow}</TableCell>
                <TableCell>{r.report_month || 'Toate'}</TableCell>
                <TableCell>{r.filter_country || 'Toate'}</TableCell>
                <TableCell className="text-right">{r.row_count}</TableCell>
                <TableCell className="text-right font-mono">
                  {r.total_value ? Math.round(r.total_value).toLocaleString('ro-RO') : '—'}
                </TableCell>
                <TableCell>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2"
                      onClick={() => handleDownloadSnapshot(r)}
                    >
                      <Download className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-destructive"
                      onClick={() => deleteReport(r.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </CardContent>
  </Card>
)}
```

- [ ] **Step 5: Verify TypeScript compiles**

Run: `npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: No errors

- [ ] **Step 6: Commit**

```bash
git add supabase/migrations/20260320100000_create_intrastat_reports.sql src/hooks/useIntrastatReports.ts src/components/reports/IntrastatReport.tsx src/lib/queryKeys.ts
git commit -m "feat: add Intrastat report history with snapshots and re-download"
```

---

## Task 2: Status Cascade RPC

### Task 2.1: Migration — Two RPC functions

**Files:**
- Create: `supabase/migrations/20260320200000_create_cascade_rpcs.sql`

- [ ] **Step 1: Write the migration with both RPCs**

```sql
-- apply_sold_car_cascade: forward cascade when contract is signed
-- Marks car as sold, deal as won, customer as client — all in one transaction with row locks
CREATE OR REPLACE FUNCTION public.apply_sold_car_cascade(
    p_car_id UUID,
    p_customer_id UUID,
    p_dealership_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_deals_updated INTEGER := 0;
    v_result JSONB;
BEGIN
    -- Authorization: verify caller belongs to this dealership
    IF NOT EXISTS (
        SELECT 1 FROM profiles WHERE id = auth.uid() AND dealership_id = p_dealership_id
    ) THEN
        RAISE EXCEPTION 'Unauthorized: user does not belong to dealership';
    END IF;

    -- Lock the car row to prevent concurrent modifications
    PERFORM id FROM cars WHERE id = p_car_id FOR UPDATE;

    -- Step 1: Mark car as sold (skip if already sold — idempotent)
    UPDATE cars
    SET status = 'sold',
        sold_at = NOW(),
        sold_to = p_customer_id
    WHERE id = p_car_id
      AND dealership_id = p_dealership_id
      AND status != 'sold';

    -- Step 2: Mark matching pipeline deals as won
    UPDATE sales_pipeline
    SET stage = 'castigat',
        probability_percentage = 100,
        stage_changed_at = NOW(),
        closed_date = CURRENT_DATE
    WHERE customer_id = p_customer_id
      AND dealership_id = p_dealership_id
      AND car_id = p_car_id
      AND closed_date IS NULL;

    GET DIAGNOSTICS v_deals_updated = ROW_COUNT;

    -- Step 3: Upgrade customer to client
    UPDATE customers
    SET lead_status = 'client'
    WHERE id = p_customer_id
      AND dealership_id = p_dealership_id;

    v_result := jsonb_build_object(
        'car_updated', true,
        'deals_updated', v_deals_updated,
        'customer_updated', true
    );

    RETURN v_result;
END;
$$;

-- revert_sold_car_cascade: reverse cascade when car leaves sold status
-- Reverts deal to negociere, customer to activ (if no other signed contracts), revokes linked contracts
CREATE OR REPLACE FUNCTION public.revert_sold_car_cascade(
    p_car_id UUID,
    p_dealership_id UUID
) RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_customer_id UUID;
    v_deals_reverted INTEGER := 0;
    v_contracts_revoked INTEGER := 0;
    v_other_signed INTEGER := 0;
    v_customer_reverted BOOLEAN := false;
    v_result JSONB;
BEGIN
    -- Authorization: verify caller belongs to this dealership
    IF NOT EXISTS (
        SELECT 1 FROM profiles WHERE id = auth.uid() AND dealership_id = p_dealership_id
    ) THEN
        RAISE EXCEPTION 'Unauthorized: user does not belong to dealership';
    END IF;

    -- Lock the car row and get customer_id
    SELECT sold_to INTO v_customer_id
    FROM cars WHERE id = p_car_id FOR UPDATE;

    -- Step 0: Clear sold_at and sold_to on the car (caller sets status separately)
    UPDATE cars
    SET sold_at = NULL, sold_to = NULL
    WHERE id = p_car_id AND dealership_id = p_dealership_id;

    -- Step 1: Find and revoke any signed sales contracts linked to this car
    UPDATE contracts
    SET status = 'cancelled'
    WHERE car_id = p_car_id
      AND dealership_id = p_dealership_id
      AND status = 'signed'
      AND document_type IN ('cvcs', 'cvc_cadru');

    GET DIAGNOSTICS v_contracts_revoked = ROW_COUNT;

    -- Step 2: Revert pipeline deals for this car from castigat → negociere
    UPDATE sales_pipeline
    SET stage = 'negociere',
        probability_percentage = 50,
        stage_changed_at = NOW(),
        closed_date = NULL
    WHERE car_id = p_car_id
      AND dealership_id = p_dealership_id
      AND stage = 'castigat';

    GET DIAGNOSTICS v_deals_reverted = ROW_COUNT;

    -- Step 3: Revert customer to activ ONLY if they have no other signed sales contracts
    IF v_customer_id IS NOT NULL THEN
        SELECT COUNT(*) INTO v_other_signed
        FROM contracts
        WHERE customer_id = v_customer_id
          AND dealership_id = p_dealership_id
          AND status = 'signed'
          AND document_type IN ('cvcs', 'cvc_cadru')
          AND car_id != p_car_id;

        IF v_other_signed = 0 THEN
            UPDATE customers
            SET lead_status = 'activ'
            WHERE id = v_customer_id
              AND dealership_id = p_dealership_id
              AND lead_status = 'client';

            v_customer_reverted := true;
        END IF;
    END IF;

    v_result := jsonb_build_object(
        'contracts_revoked', v_contracts_revoked,
        'deals_reverted', v_deals_reverted,
        'customer_reverted', v_customer_reverted,
        'customer_id', v_customer_id
    );

    RETURN v_result;
END;
$$;

-- Grant execute to authenticated users (RLS on underlying tables still applies for reads)
GRANT EXECUTE ON FUNCTION public.apply_sold_car_cascade(UUID, UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revert_sold_car_cascade(UUID, UUID) TO authenticated;
```

- [ ] **Step 2: Verify migration file**

Run: `wc -l supabase/migrations/20260320200000_create_cascade_rpcs.sql`
Expected: ~100 lines

### Task 2.2: Confirmation Dialog — SoldCascadeDialog

**Files:**
- Create: `src/components/cars/SoldCascadeDialog.tsx`

- [ ] **Step 1: Create the dialog component**

```tsx
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface SoldCascadeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  newStatus: string;
  contractCount: number;
  onConfirm: () => void;
}

const STATUS_LABELS: Record<string, string> = {
  available: 'Disponibil',
  reserved: 'Rezervat',
  in_transit: 'Pe drum',
  in_compliance: 'Conformizare',
};

export function SoldCascadeDialog({
  open,
  onOpenChange,
  newStatus,
  contractCount,
  onConfirm,
}: SoldCascadeDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Confirmare schimbare status</AlertDialogTitle>
          <AlertDialogDescription className="space-y-2">
            <p>
              Mașina este marcată ca <strong>vândută</strong>. Schimbarea statusului în{' '}
              <strong>{STATUS_LABELS[newStatus] || newStatus}</strong> va declanșa automat:
            </p>
            <ul className="list-disc list-inside text-sm space-y-1">
              {contractCount > 0 && (
                <li>
                  {contractCount} contract{contractCount > 1 ? 'e' : ''} de vânzare vor fi anulate
                </li>
              )}
              <li>Deal-urile câștigate vor reveni la „Negociere"</li>
              <li>Clientul va reveni la statusul „Activ" (dacă nu are alte contracte semnate)</li>
            </ul>
            <p className="font-medium pt-1">Ești sigur că vrei să continui?</p>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Anulează</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Da, schimbă statusul</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
```

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit --pretty 2>&1 | grep SoldCascadeDialog`
Expected: No errors

### Task 2.3: Replace frontend cascade in useContracts.ts

**Files:**
- Modify: `src/hooks/useContracts.ts:484-697`

- [ ] **Step 1: Replace forward cascade (lines 484-626)**

Replace the entire forward cascade block (from `// When a SALES contract is signed` to the closing `}` of the try/catch) with:

```typescript
      // When a SALES contract is signed, cascade via RPC (atomic, server-side)
      const SALES_CONTRACT_TYPES = ['cvcs', 'cvc_cadru'];
      const isSalesContract = SALES_CONTRACT_TYPES.includes(data.document_type);

      if (input.status === 'signed' && isSalesContract && data.car_id && data.customer_id) {
        const { error: cascadeError } = await supabase.rpc('apply_sold_car_cascade', {
          p_car_id: data.car_id,
          p_customer_id: data.customer_id,
          p_dealership_id: data.dealership_id,
        });

        if (cascadeError) {
          // Revert contract status
          await supabase
            .from('contracts')
            .update({ status: prevContract?.status ?? 'generated', signed_date: prevContract?.signed_date ?? null })
            .eq('id', id);
          throw new Error(`Semnarea contractului a eșuat: ${cascadeError.message}`);
        }
      }
```

- [ ] **Step 2: Replace reverse cascade (lines 628-697)**

Replace the entire reverse cascade block with:

```typescript
      // Reverse cascade: when a signed sales contract is reverted, undo via RPC
      const REVERSE_SALES_TYPES = ['cvcs', 'cvc_cadru'];
      const wasSignedSalesContract =
        prevContract?.status === 'signed' &&
        REVERSE_SALES_TYPES.includes(prevContract?.document_type);
      const isNoLongerSigned = input.status && input.status !== 'signed';

      if (wasSignedSalesContract && isNoLongerSigned && prevContract.car_id) {
        try {
          // RPC clears sold_at/sold_to, revokes contracts, reverts deals+customer
          await supabase.rpc('revert_sold_car_cascade', {
            p_car_id: prevContract.car_id,
            p_dealership_id: prevContract.dealership_id,
          });
          // Also revert car status to available
          await supabase
            .from('cars')
            .update({ status: 'available' })
            .eq('id', prevContract.car_id);
        } catch (reverseError) {
          console.error('Reverse cascade failed:', reverseError);
          // Non-blocking — contract status change already succeeded
        }
      }
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: No errors

### Task 2.4: Add cascade to car status changes

**Files:**
- Modify: `src/hooks/useCars.ts` — add helper function
- Modify: `src/pages/cars/CarsIndex.tsx` — wire dialog
- Modify: `src/pages/cars/CarDetailPageRoute.tsx` — wire dialog

- [ ] **Step 1: Add checkSoldContracts helper to useCars.ts**

Add after the `checkIncidentServiceOrder` function (after line 28):

```typescript
export async function checkSoldContracts(carId: string, dealershipId: string): Promise<number> {
  const { count } = await supabase
    .from('contracts')
    .select('id', { count: 'exact', head: true })
    .eq('car_id', carId)
    .eq('dealership_id', dealershipId)
    .eq('status', 'signed')
    .in('document_type', ['cvcs', 'cvc_cadru']);
  return count ?? 0;
}

export async function revertSoldCascade(carId: string, dealershipId: string) {
  const { data, error } = await supabase.rpc('revert_sold_car_cascade', {
    p_car_id: carId,
    p_dealership_id: dealershipId,
  });
  if (error) throw error;
  return data;
}
```

- [ ] **Step 2: Wire SoldCascadeDialog in CarsIndex.tsx**

Add imports:
```typescript
import { SoldCascadeDialog } from '@/components/cars/SoldCascadeDialog';
import { checkSoldContracts, revertSoldCascade } from '@/hooks/useCars';
```

Add state (next to existing dialog states):
```typescript
const [soldDialogOpen, setSoldDialogOpen] = useState(false);
const [soldContractCount, setSoldContractCount] = useState(0);
```

In `handleStatusChange`, add a check BEFORE `in_compliance` check (after the `reserved` check):

```typescript
    // Check if changing FROM sold — needs cascade confirmation
    const car = cars.find((c) => c.id === carId);
    if (car?.status === 'sold' && status !== 'sold') {
      try {
        const contractCount = await checkSoldContracts(carId, profile?.dealership_id || '');
        setSoldContractCount(contractCount);
        setPendingStatusChange({ carId, newStatus: status, wasReserved: false });
        setSoldDialogOpen(true);
        return;
      } catch {
        // If check fails, proceed anyway
      }
    }
```

Add handler:
```typescript
const handleSoldCascadeConfirm = async () => {
  setSoldDialogOpen(false);
  if (!pendingStatusChange) return;
  try {
    // RPC clears sold_at/sold_to, revokes contracts, reverts deals+customer
    await revertSoldCascade(pendingStatusChange.carId, profile?.dealership_id || '');
    // Now apply the new status (sold_at/sold_to already cleared by RPC)
    await applyStatusChange(pendingStatusChange.carId, pendingStatusChange.newStatus);
    queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
    queryClient.invalidateQueries({ queryKey: queryKeys.customers });
    queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
  } catch {
    toast.error('Eroare la actualizarea statusului');
  }
  setPendingStatusChange(null);
};
```

Add dialog JSX (next to other dialogs):
```tsx
<SoldCascadeDialog
  open={soldDialogOpen}
  onOpenChange={setSoldDialogOpen}
  newStatus={pendingStatusChange?.newStatus || ''}
  contractCount={soldContractCount}
  onConfirm={handleSoldCascadeConfirm}
/>
```

- [ ] **Step 3: Wire same logic in CarDetailPageRoute.tsx**

Same pattern as CarsIndex — add imports, state, check in handleStatusChange, handler, and dialog JSX.

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: No errors

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260320200000_create_cascade_rpcs.sql \
  src/components/cars/SoldCascadeDialog.tsx \
  src/hooks/useContracts.ts \
  src/hooks/useCars.ts \
  src/pages/cars/CarsIndex.tsx \
  src/pages/cars/CarDetailPageRoute.tsx
git commit -m "feat: move status cascade to atomic RPC + add sold→other propagation with confirmation dialog"
```

---

## Task 3: cnp_cui + representative_name Cleanup

### Task 3.1: Migration — DROP legacy columns

**Files:**
- Create: `supabase/migrations/20260320300000_drop_legacy_columns.sql`

- [ ] **Step 1: Write the migration**

```sql
-- Drop deprecated columns. Data has been migrated to cnp/cui and representative_first_name/representative_last_name.
-- Backfill migration: 20260319210000_backfill_cnp_cui_split.sql

-- Verify backfill completeness before dropping
DO $$
DECLARE
  v_missing_cnp INTEGER;
  v_missing_rep INTEGER;
BEGIN
  -- Check for any customers where cnp_cui has data but cnp/cui don't
  SELECT COUNT(*) INTO v_missing_cnp
  FROM customers
  WHERE cnp_cui IS NOT NULL
    AND cnp IS NULL
    AND cui IS NULL;

  IF v_missing_cnp > 0 THEN
    RAISE EXCEPTION 'Found % customers with cnp_cui but no cnp/cui — run backfill first', v_missing_cnp;
  END IF;

  -- Check for any customers where representative_name has data but split fields don't
  SELECT COUNT(*) INTO v_missing_rep
  FROM customers
  WHERE representative_name IS NOT NULL
    AND representative_first_name IS NULL
    AND representative_last_name IS NULL;

  IF v_missing_rep > 0 THEN
    RAISE EXCEPTION 'Found % customers with representative_name but no split fields — run backfill first', v_missing_rep;
  END IF;
END $$;

-- Drop columns
ALTER TABLE public.customers DROP COLUMN IF EXISTS cnp_cui;
ALTER TABLE public.customers DROP COLUMN IF EXISTS representative_name;
```

- [ ] **Step 2: Verify migration file**

Run: `cat supabase/migrations/20260320300000_drop_legacy_columns.sql | wc -l`

### Task 3.2: Regenerate Supabase types

- [ ] **Step 1: Regenerate types after migration is applied**

Run: `npx supabase gen types --lang=typescript --project-id rlimecnytanppzmgbtlp > src/integrations/supabase/types.ts`

This will automatically remove `cnp_cui` and `representative_name` from Row/Insert/Update types, and also add the missing CI fields (id_issued_by, id_issue_date, id_expiry_date, representative_id_issued_by, etc.).

### Task 3.3: Remove fallback logic from hooks

**Files to modify** (remove `cnp_cui` and `representative_name` references):

- [ ] **Step 1: src/hooks/useCustomers.ts** — Remove `c.cnp_cui` from search filter array, keep only `c.cnp, c.cui`

- [ ] **Step 2: src/hooks/useAllTestDrives.ts** — Remove `cnp_cui` and `representative_name` from type definition and query select

- [ ] **Step 3: src/hooks/useSales.ts** — Remove `cnp_cui` and `representative_name` from type definition and query select

- [ ] **Step 4: src/hooks/usePdfGenerator.ts** — Remove `cnp_cui` from query select, simplify mapping (remove `?? cnp_cui` fallbacks), remove `representative_name` split fallback

- [ ] **Step 5: src/hooks/useContracts.ts** — Remove `cnp_cui` and `representative_name` from query select

- [ ] **Step 6: src/hooks/useInvoices.ts** — Remove `cnp_cui` fallback, use `cui` directly

- [ ] **Step 7: src/hooks/useSalePdfGenerator.ts** — Same as usePdfGenerator: remove fallbacks

- [ ] **Step 8: src/hooks/useReceivedInvoices.ts** — Remove `cnp_cui` from query and matching logic

### Task 3.4: Remove fallback logic from components

- [ ] **Step 1: src/components/customers/CustomerEditForm.tsx** — Remove `cnp_cui` from form initialization fallback (lines ~255-256), remove backward compat writes (lines ~406, ~433), remove `representative_name` backward compat write (line ~446-448)

- [ ] **Step 2: src/components/customers/CustomerFormDialog.tsx** — Same changes as CustomerEditForm

- [ ] **Step 3: src/components/customers/CustomersList.tsx** — Change `customer.cui || customer.cnp_cui || '—'` to `customer.cui || '—'`

- [ ] **Step 4: src/components/customers/ContractReadinessBadge.tsx** — Remove `&& !customer.cnp_cui` from checks

- [ ] **Step 5: src/components/customers/CustomerDetailsSheet.tsx** — Remove `|| customer.cnp_cui` fallbacks

- [ ] **Step 6: src/components/layout/GlobalSearch.tsx** — Remove any cnp_cui references (if present)

### Task 3.5: Remove fallback logic from pages

- [ ] **Step 1: src/pages/tasks/TaskDetailPage.tsx** — Remove `cnp_cui` from query select and display fallback

- [ ] **Step 2: src/pages/sales/SaleDetailPage.tsx** — Remove `cnp_cui` and `representative_name` from query and display

- [ ] **Step 3: src/pages/customers/CustomersIndex.tsx** — Remove `cnp_cui` and `representative_name` fallbacks

- [ ] **Step 4: src/pages/customers/CustomerDetailsPage.tsx** — Remove `|| customer.cnp_cui` fallbacks, remove `representative_name` split fallback

- [ ] **Step 5: src/pages/contracts/DocumentDetailPage.tsx** — Remove `cnp_cui` from type definition and all display fallbacks, remove `representative_name` fallback in snapshot display

- [ ] **Step 6: src/pages/test-drives/TestDriveDetailPage.tsx** — Remove `|| td.customer.cnp_cui` fallback

### Task 3.6: Remove fallback logic from lib files

- [ ] **Step 1: src/lib/documentTemplates.ts** — Remove deprecated `cnp_cui` from TemplateData type

- [ ] **Step 2: src/lib/pdf/types.ts** — Remove deprecated `cnp_cui` and `representative_name` from PdfCustomerData type (remove the fields + @deprecated comments)

### Task 3.7: Update tests

- [ ] **Step 1: src/test/data-saving.test.ts** — Remove `representative_name` references

- [ ] **Step 2: src/test/customers-integration.test.tsx** — Replace `cnp_cui` with `cnp` or `cui` in test data

- [ ] **Step 3: src/test/invoices-integration.test.tsx** — Replace `cnp_cui` with `cui` in test data and matching tests

- [ ] **Step 4: src/test/sales-integration.test.tsx** — Replace `cnp_cui` and `representative_name` with new fields in test data

- [ ] **Step 5: Run all tests**

Run: `npx vitest run 2>&1 | tail -20`
Expected: All tests pass

- [ ] **Step 6: Verify TypeScript compiles**

Run: `npx tsc --noEmit --pretty 2>&1 | head -20`
Expected: No errors

- [ ] **Step 7: Commit**

```bash
git add supabase/migrations/20260320300000_drop_legacy_columns.sql \
  src/integrations/supabase/types.ts \
  src/hooks/ src/components/ src/pages/ src/lib/ src/test/
git commit -m "refactor: drop deprecated cnp_cui and representative_name columns, remove all fallback logic"
```

---

## Execution Order

Tasks 1, 2, and 3 are **fully independent** and can run in parallel with separate agents.

**Recommended agent split:**
- **Agent 1:** Task 1 (Intrastat history) — 1 migration + 1 hook + 1 component modification
- **Agent 2:** Task 2 (Cascade RPC) — 1 migration + 1 component + 4 file modifications
- **Agent 3:** Task 3 (cnp_cui cleanup) — 1 migration + ~25 file modifications

**Dependencies:**
- Task 3 requires migration to be applied to Supabase BEFORE regenerating types
- Task 2 requires migration to be applied BEFORE testing RPC calls
- Task 1 has no external dependencies

## Post-Implementation

1. Apply all 3 migrations to Supabase: `supabase db push --include-all`
2. Regenerate types: `npx supabase gen types --lang=typescript --project-id rlimecnytanppzmgbtlp > src/integrations/supabase/types.ts`
3. Run `npx tsc --noEmit` — zero errors
4. Run `npx vitest run` — all tests pass
5. Run `npx @biomejs/biome format --write src/` — format all files
6. Test on localhost: create Intrastat report, save, re-download; change car from sold, verify cascade; verify customer forms still work without cnp_cui
