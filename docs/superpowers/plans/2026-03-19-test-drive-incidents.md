# Test-Drive Incident Reporting — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add incident reporting to test-drives that auto-creates service orders and manages car status.

**Architecture:** New `test_drive_incidents` + `incident_attachments` tables, a React hook (`useTestDriveIncident`), a tab component (`TestDriveIncidentTab`) with inline report form, and a confirmation dialog when changing car status from `in_compliance`. Also removes unused `in_progress` status from test-drives.

**Tech Stack:** Supabase (Postgres + Storage), React, TypeScript, TanStack Query, shadcn/ui, Zod

**Spec:** `docs/superpowers/specs/2026-03-19-test-drive-incidents-design.md`

---

## File Map

| Action | File | Responsibility |
|--------|------|---------------|
| Create | `supabase/migrations/20260319200000_create_test_drive_incidents.sql` | Tables, RLS, indexes, trigger, storage bucket |
| Create | `supabase/migrations/20260319200001_remove_test_drive_in_progress.sql` | Remove `in_progress` from test_drives status CHECK |
| Modify | `src/lib/queryKeys.ts` | Add `testDriveIncident` + `incidentAttachments` keys |
| Create | `src/hooks/useTestDriveIncident.ts` | CRUD hook: fetch, create (+ auto service order + car status), update, upload/delete files |
| Create | `src/components/test-drives/TestDriveIncidentTab.tsx` | Tab UI: empty state, report form, filled state with gallery/docs |
| Modify | `src/pages/test-drives/TestDriveDetailPage.tsx` | Add Incident tab (7th), import component |
| Modify | `src/components/test-drives/TestDrivesList.tsx` | Add red AlertTriangle indicator for incidents |
| Modify | `src/hooks/useCars.ts` | Add `checkIncidentServiceOrder` helper (not a hook — plain async function) |
| Create | `src/components/cars/IncidentServiceOrderDialog.tsx` | Confirmation dialog for car status change from `in_compliance` |
| Create | `src/components/test-drives/IncidentReportDialog.tsx` | Report form dialog (extracted from tab to keep files focused) |
| Modify | Car status change call sites | Wire confirmation dialog — grep for `in_compliance` to find all locations |

---

## Task 1: Database Migration — Incidents Tables

**Files:**
- Create: `supabase/migrations/20260319200000_create_test_drive_incidents.sql`

- [ ] **Step 1: Write the migration**

```sql
-- Test-drive incident reporting tables
-- Spec: docs/superpowers/specs/2026-03-19-test-drive-incidents-design.md

-- 1. Main incidents table
CREATE TABLE public.test_drive_incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
    test_drive_id UUID NOT NULL REFERENCES public.test_drives(id) ON DELETE CASCADE,
    car_id UUID NOT NULL REFERENCES public.cars(id) ON DELETE CASCADE,
    reported_by UUID NOT NULL REFERENCES auth.users(id),

    description TEXT NOT NULL,
    damage_zones TEXT,
    responsible_party TEXT NOT NULL CHECK (responsible_party IN ('client', 'agent', 'third_party')),

    police_report_number TEXT,
    insurance_policy_number TEXT,
    insurance_type TEXT CHECK (insurance_type IN ('RCA', 'CASCO') OR insurance_type IS NULL),
    insurance_company TEXT,

    service_order_id UUID REFERENCES public.service_orders(id) ON DELETE SET NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_incident_per_test_drive UNIQUE (test_drive_id)
);

ALTER TABLE public.test_drive_incidents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view incidents in their dealership"
    ON public.test_drive_incidents FOR SELECT
    USING (dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Users can insert incidents in their dealership"
    ON public.test_drive_incidents FOR INSERT
    WITH CHECK (dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Users can update incidents in their dealership"
    ON public.test_drive_incidents FOR UPDATE
    USING (dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Users can delete incidents in their dealership"
    ON public.test_drive_incidents FOR DELETE
    USING (dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE INDEX idx_test_drive_incidents_dealership ON public.test_drive_incidents(dealership_id);
CREATE INDEX idx_test_drive_incidents_test_drive ON public.test_drive_incidents(test_drive_id);
CREATE INDEX idx_test_drive_incidents_car ON public.test_drive_incidents(car_id);
CREATE INDEX idx_test_drive_incidents_service_order ON public.test_drive_incidents(service_order_id);

CREATE TRIGGER set_updated_at_test_drive_incidents
    BEFORE UPDATE ON public.test_drive_incidents
    FOR EACH ROW
    EXECUTE FUNCTION public.moddatetime(updated_at);

-- 2. Incident attachments (photos + documents)
CREATE TABLE public.incident_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
    incident_id UUID NOT NULL REFERENCES public.test_drive_incidents(id) ON DELETE CASCADE,
    file_type TEXT NOT NULL CHECK (file_type IN ('photo', 'document')),
    file_name TEXT NOT NULL,
    file_url TEXT NOT NULL,
    file_size INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.incident_attachments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view incident attachments in their dealership"
    ON public.incident_attachments FOR SELECT
    USING (dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Users can insert incident attachments in their dealership"
    ON public.incident_attachments FOR INSERT
    WITH CHECK (dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Users can delete incident attachments in their dealership"
    ON public.incident_attachments FOR DELETE
    USING (dealership_id = (SELECT dealership_id FROM public.profiles WHERE id = auth.uid()));

CREATE INDEX idx_incident_attachments_incident ON public.incident_attachments(incident_id);
CREATE INDEX idx_incident_attachments_dealership ON public.incident_attachments(dealership_id);

-- 3. Storage bucket for incident files
INSERT INTO storage.buckets (id, name, public)
VALUES ('incident-files', 'incident-files', false)
ON CONFLICT (id) DO NOTHING;

-- Storage policies with dealership isolation via folder path: {dealership_id}/{incident_id}/...
CREATE POLICY "Users can upload incident files to their dealership folder"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'incident-files'
        AND auth.role() = 'authenticated'
        AND (SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()) = (storage.foldername(name))[1]
    );

CREATE POLICY "Users can view incident files in their dealership folder"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'incident-files'
        AND auth.role() = 'authenticated'
        AND (SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()) = (storage.foldername(name))[1]
    );

CREATE POLICY "Users can delete incident files in their dealership folder"
    ON storage.objects FOR DELETE
    USING (
        bucket_id = 'incident-files'
        AND auth.role() = 'authenticated'
        AND (SELECT dealership_id::text FROM public.profiles WHERE id = auth.uid()) = (storage.foldername(name))[1]
    );
```

- [ ] **Step 2: Verify migration file exists**

Run: `ls -la supabase/migrations/20260319200000_create_test_drive_incidents.sql`

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260319200000_create_test_drive_incidents.sql
git commit -m "feat: add test_drive_incidents + incident_attachments tables"
```

---

## Task 2: Database Migration — Remove `in_progress` Status

**Files:**
- Create: `supabase/migrations/20260319200001_remove_test_drive_in_progress.sql`

- [ ] **Step 1: Write the migration**

```sql
-- Remove unused 'in_progress' status from test_drives.
-- Agents go directly from 'scheduled' to 'completed' in practice.

-- Update any existing in_progress test drives to completed
UPDATE public.test_drives SET status = 'completed' WHERE status = 'in_progress';

-- Drop old constraint and create new one without in_progress
ALTER TABLE public.test_drives DROP CONSTRAINT IF EXISTS test_drives_status_check;
ALTER TABLE public.test_drives ADD CONSTRAINT test_drives_status_check
    CHECK (status IN ('scheduled', 'completed', 'cancelled', 'no_show'));
```

- [ ] **Step 2: Commit**

```bash
git add supabase/migrations/20260319200001_remove_test_drive_in_progress.sql
git commit -m "feat: remove unused in_progress status from test-drives"
```

---

## Task 3: Update Frontend — Remove `in_progress` References

**Files (grep all test-drive related files for `in_progress`):**
- Modify: `src/pages/test-drives/TestDriveDetailPage.tsx`
- Modify: `src/pages/test-drives/TestDrivesIndex.tsx`
- Modify: `src/components/test-drives/TestDriveFormFields.tsx`
- Modify: `src/components/test-drives/TestDrivesList.tsx`
- Modify: `src/components/test-drives/TestDriveKPIs.tsx`
- Modify: `src/components/test-drives/TestDriveActionsDropdown.tsx`
- Modify: `src/components/test-drives/TestDriveHistoryTable.tsx`
- Modify: `src/components/test-drives/TestDrivesFilters.tsx`
- Modify: `src/components/test-drives/TestDriveViewDialog.tsx`
- Modify: `src/hooks/useAllTestDrives.ts`
- Check: `src/components/layout/GlobalSearch.tsx` (only if test-drive related)

- [ ] **Step 1: Search all `in_progress` references**

Run: `cd D:/PROJECTS/CRM/dealership-companion && grep -rn "in_progress" src/ --include="*.ts" --include="*.tsx" | grep -i "test.drive\|test_drive"`

- [ ] **Step 2: Remove `in_progress` from all status maps, filters, badge configs, KPI counts, and form dropdowns**

In each file found:
- Remove `in_progress` from status option arrays/objects
- Remove `in_progress` from KPI display (TestDriveKPIs — remove the card/count)
- Remove `in_progress` from badge color maps
- Remove `in_progress` from filter options
- Keep `scheduled`, `completed`, `cancelled`, `no_show` only
- Note: `in_progress` in non-test-drive contexts (e.g., sale statuses) should NOT be touched

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 4: Commit specific files**

```bash
git add src/pages/test-drives/ src/components/test-drives/ src/hooks/useAllTestDrives.ts
git commit -m "refactor: remove in_progress status from test-drive frontend"
```

---

## Task 4: Query Keys + Hook — `useTestDriveIncident`

**Files:**
- Modify: `src/lib/queryKeys.ts`
- Create: `src/hooks/useTestDriveIncident.ts`

- [ ] **Step 1: Add query keys**

In `src/lib/queryKeys.ts`, add:
```typescript
testDriveIncident: (testDriveId?: string) => ['test-drive-incident', testDriveId] as const,
incidentAttachments: (incidentId?: string) => ['incident-attachments', incidentId] as const,
```

- [ ] **Step 2: Create the hook file**

Create `src/hooks/useTestDriveIncident.ts` with:

```typescript
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { queryKeys } from '@/lib/queryKeys';
import { toast } from 'sonner';

export interface TestDriveIncident {
  id: string;
  test_drive_id: string;
  car_id: string;
  reported_by: string;
  description: string;
  damage_zones: string | null;
  responsible_party: 'client' | 'agent' | 'third_party';
  police_report_number: string | null;
  insurance_policy_number: string | null;
  insurance_type: 'RCA' | 'CASCO' | null;
  insurance_company: string | null;
  service_order_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface IncidentAttachment {
  id: string;
  file_type: 'photo' | 'document';
  file_name: string;
  file_url: string;
  file_size: number | null;
}

export interface IncidentWithAttachments extends TestDriveIncident {
  attachments: IncidentAttachment[];
}

interface CreateIncidentInput {
  test_drive_id: string;
  car_id: string;
  description: string;
  damage_zones?: string;
  responsible_party: 'client' | 'agent' | 'third_party';
  police_report_number?: string;
  insurance_policy_number?: string;
  insurance_type?: 'RCA' | 'CASCO';
  insurance_company?: string;
  km_end?: number | null;
  photos?: File[];
  documents?: File[];
}

interface UpdateIncidentInput {
  id: string;
  description?: string;
  damage_zones?: string;
  responsible_party?: 'client' | 'agent' | 'third_party';
  police_report_number?: string;
  insurance_policy_number?: string;
  insurance_type?: 'RCA' | 'CASCO' | null;
  insurance_company?: string;
}
```

The hook exports:

**`useTestDriveIncident(testDriveId)`** — Query that fetches incident + attachments for a test-drive. Returns `{ incident: IncidentWithAttachments | null, isLoading }`.

**`useCreateIncident()`** — Mutation that:
1. Inserts into `test_drive_incidents` (include `dealership_id` from profile)
2. Creates service order via `supabase.from('service_orders').insert(...)` with `client_request`, `internal_notes`, `km_at_reception`, `reception_date: null`, `status: 'scheduled'`, `priority: 'normal'`
3. Updates incident with `service_order_id`
4. Uploads photos/documents to `incident-files` bucket, inserts into `incident_attachments`
5. For incident photos: also inserts into `service_photos` table with `storage_path` prefixed by bucket name (`incident-files/{path}`) and `photo_type: 'before'`. The service detail page photo viewer must handle cross-bucket URLs — generate signed URL from `incident-files` bucket when path starts with `incident-files/`
6. Updates car status to `in_compliance` (unless already `in_compliance` — in that case show info toast "Mașina este deja în conformare")
7. Logs activity: "Incident raportat — service order creat automat"
9. Shows success toast with link: "Incident raportat! Service order creat automat." + action button "Vezi Service Order →" that navigates to `/service?orderId={service_order_id}`. This tells the agent they can add parts, labor, mechanic etc. from the service module.
8. Invalidates query keys: `testDriveIncident`, `incidentAttachments`, `testDrive`, `allTestDrives`, `serviceOrders`, `cars`

**`useUpdateIncident()`** — Mutation that updates incident text fields only. Invalidates `testDriveIncident`.

**`useUploadIncidentFile()`** — Mutation: uploads file to storage, inserts `incident_attachments` row. If `file_type === 'photo'`, also creates `service_photos` reference on the linked service order.

**`useDeleteIncidentFile()`** — Mutation: deletes from storage + `incident_attachments` row.

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 4: Commit**

```bash
git add src/lib/queryKeys.ts src/hooks/useTestDriveIncident.ts
git commit -m "feat: add useTestDriveIncident hook with auto service order creation"
```

---

## Task 5: Incident Tab + Report Dialog Components

**Files:**
- Create: `src/components/test-drives/TestDriveIncidentTab.tsx`
- Create: `src/components/test-drives/IncidentReportDialog.tsx`

- [ ] **Step 1: Create the component**

`TestDriveIncidentTab` receives props: `testDriveId: string`, `carId: string`, `testDriveStatus: string`, `kmEnd: number | null`.

**Structure:**
1. Uses `useTestDriveIncident(testDriveId)` to fetch existing incident
2. **Empty state** (no incident): AlertTriangle icon + message + "Raportează Incident" button (disabled if `testDriveStatus !== 'completed'`, shows tooltip explaining why)
3. **Report form** — extracted into `IncidentReportDialog.tsx` (Dialog component with these fields):
   - Descriere (Textarea, required)
   - Zone afectate (Input, placeholder: "ex: bară față, ușă stânga")
   - Persoana vinovată (Select: Client / Agent / Terță parte, required)
   - Nr. dosar poliție (Input, optional)
   - Asigurator (Input, optional)
   - Tip asigurare (Select: RCA / CASCO, conditional — visible when `insurance_company` is filled)
   - Nr. poliță (Input, conditional — visible when `insurance_company` is filled)
   - Poze (file input, multiple, accept="image/*")
   - Documente (file input, multiple, accept="image/*,.pdf")
   - Props: `open`, `onOpenChange`, `onSubmit`, `defaultValues?` (for edit mode)
4. **Filled state** (incident exists):
   - Card: description, damage zones, responsible party (with label translation)
   - Card: police/insurance info (only if any field filled)
   - Photo gallery: grid of thumbnails (aspect-square, object-cover), click to open in new tab
   - Documents list: file name + Download button
   - Button: "Vezi Service Order →" (navigates to `/service?orderId={service_order_id}`)
   - Edit button (Pencil) to re-open form with pre-filled values
   - Warning if `service_order_id` is null: "Service order-ul asociat a fost șters." + Button "Recreează Service Order" that calls `useCreateIncident` logic to create a new one

**UI patterns to follow:**
- Use `Card`, `CardHeader`, `CardContent` from shadcn
- Use `Dialog` for the report form
- Use `Button variant="destructive"` for "Raportează Incident"
- Romanian labels throughout
- Icons: `AlertTriangle`, `Shield`, `Camera`, `FileText`, `Pencil`, `ExternalLink`

- [ ] **Step 2: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 3: Commit**

```bash
git add src/components/test-drives/TestDriveIncidentTab.tsx src/components/test-drives/IncidentReportDialog.tsx
git commit -m "feat: add TestDriveIncidentTab + IncidentReportDialog components"
```

---

## Task 6: Wire Incident Tab into TestDriveDetailPage

**Files:**
- Modify: `src/pages/test-drives/TestDriveDetailPage.tsx`

- [ ] **Step 1: Add the tab**

1. Import `TestDriveIncidentTab` and `AlertTriangle` icon
2. Add `'incident'` to `VALID_TABS` array
3. Add `incident: 'Incident'` to `TAB_LABELS` map
4. Add `TabsTrigger` after the "Activitate" tab:
```tsx
<TabsTrigger value="incident" className="gap-1.5 px-3">
  <AlertTriangle className="h-4 w-4" /> Incident
</TabsTrigger>
```
5. Add `TabsContent`:
```tsx
<TabsContent value="incident">
  <TestDriveIncidentTab
    testDriveId={testDrive.id}
    carId={testDrive.car_id}
    testDriveStatus={testDrive.status}
    kmEnd={testDrive.test_drive_km_end}
  />
</TabsContent>
```
6. If incident exists, add a red dot indicator on the tab trigger (similar to task count badge pattern)

- [ ] **Step 2: Add mobile tab option**

Find the mobile `Select` dropdown for tabs and add `incident` option with the same label.

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 4: Commit**

```bash
git add src/pages/test-drives/TestDriveDetailPage.tsx
git commit -m "feat: add Incident tab to TestDriveDetailPage"
```

---

## Task 7: Incident Indicator on TestDrivesList

**Files:**
- Modify: `src/components/test-drives/TestDrivesList.tsx`

- [ ] **Step 1: Add incident query**

Add a query to fetch test-drive IDs that have incidents:
```typescript
const { data: incidentTestDriveIds = [] } = useQuery({
  queryKey: queryKeys.testDriveIncident('list'),
  queryFn: async () => {
    const { data } = await supabase
      .from('test_drive_incidents')
      .select('test_drive_id')
      .eq('dealership_id', profile?.dealership_id!);
    return (data || []).map(d => d.test_drive_id);
  },
  enabled: !!profile?.dealership_id,
});
```

- [ ] **Step 2: Add AlertTriangle icon**

In both mobile card and desktop table row, next to the test-drive date or status badge, show:
```tsx
{incidentTestDriveIds.includes(td.id) && (
  <AlertTriangle className="h-4 w-4 text-red-500 shrink-0" />
)}
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 4: Commit**

```bash
git add src/components/test-drives/TestDrivesList.tsx
git commit -m "feat: add incident indicator on test-drives list"
```

---

## Task 8: Car Status Change — Incident Service Order Confirmation

**Files:**
- Create: `src/components/cars/IncidentServiceOrderDialog.tsx`
- Modify: `src/hooks/useCars.ts`

- [ ] **Step 1: Create confirmation dialog component**

`IncidentServiceOrderDialog` props:
- `open: boolean`
- `onConfirm: (finalizeServiceOrder: boolean) => void`
- `onCancel: () => void`

Content:
```
"Mașina are un service order activ generat dintr-un incident de test-drive.
Vrei să finalizezi și service order-ul automat?"

[Da, finalizează] [Nu, doar schimbă statusul]
```

Uses `AlertDialog` from shadcn.

- [ ] **Step 2: Add `checkIncidentServiceOrder` helper in `useCars.ts`**

This is a plain async function (NOT a hook — no `use` prefix):

```typescript
export async function checkIncidentServiceOrder(carId: string): Promise<string | null> {
  // Returns the active service_order_id linked to an incident, or null
  const { data } = await supabase
    .from('test_drive_incidents')
    .select('service_order_id')
    .eq('car_id', carId)
    .not('service_order_id', 'is', null)
    .limit(1);

  if (!data?.[0]?.service_order_id) return null;

  // Check if service order is still active (not completed/cancelled)
  const { data: so } = await supabase
    .from('service_orders')
    .select('id, status')
    .eq('id', data[0].service_order_id)
    .in('status', ['scheduled', 'in_service'])
    .single();

  return so?.id || null;
}
```
```

- [ ] **Step 3: Wire into car status change flow**

In the places where car status is changed from `in_compliance` to another status, add:
1. Before applying the status change, call `useIncidentServiceOrderCheck(carId)`
2. If it returns a service order ID, show `IncidentServiceOrderDialog`
3. On "Da, finalizează": update service order status to `completed`, then change car status
4. On "Nu, doar schimbă statusul": change car status only

Key locations to wire (grep for `in_compliance` and car status Select components):
- `src/components/cars/CarDetailPage.tsx` (car detail status dropdown)
- `src/components/cars/CarsList.tsx` (inline status change in table)
- `src/components/cars/CarsGridView.tsx` (grid card status change)
- Any other file where `updateCarMutation` is called with a status change
- Note: TestDriveDetailPage changes TEST DRIVE status, not car status — do NOT wire there

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`

- [ ] **Step 5: Commit**

```bash
git add src/components/cars/IncidentServiceOrderDialog.tsx src/hooks/useCars.ts
git commit -m "feat: add confirmation dialog for car status change with active incident service order"
```

---

## Task 9: Final Integration + Verification

- [ ] **Step 1: Run TypeScript check**

Run: `npx tsc --noEmit`
Expected: 0 errors

- [ ] **Step 2: Run Biome format**

Run: `npx @biomejs/biome format --write src/hooks/useTestDriveIncident.ts src/components/test-drives/TestDriveIncidentTab.tsx src/components/cars/IncidentServiceOrderDialog.tsx`

- [ ] **Step 3: Test on localhost**

Open `http://localhost:8080`:
1. Go to a completed test-drive → verify "Incident" tab appears
2. Click "Raportează Incident" → fill form → submit
3. Verify service order created in /service
4. Verify car status changed to `in_compliance`
5. Verify incident photos appear on service order as "before"
6. Try changing car status from `in_compliance` → verify confirmation popup
7. Go to test-drives list → verify red triangle on the test-drive with incident
8. Go to a scheduled test-drive → verify "Raportează Incident" button is disabled

- [ ] **Step 4: Apply migrations to Supabase**

Run:
```bash
npx supabase db push --include-all
```

- [ ] **Step 5: Final commit**

```bash
git add -A
git commit -m "feat: complete test-drive incident reporting with auto service order"
```
