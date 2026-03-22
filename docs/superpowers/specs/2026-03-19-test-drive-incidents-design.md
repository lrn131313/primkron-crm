# Design: Test-Drive Incident Reporting

## Summary

Add an "Incident" tab to TestDriveDetailPage that allows agents to report accidents/damage that occurred during a test-drive. Reporting an incident automatically creates a service order on the car, copies incident photos as "before" photos on the service order, and sets the car status to `in_compliance`. When the car status is changed away from `in_compliance`, a confirmation dialog asks whether to also finalize the linked service order.

## Problem

Currently there is no way to formally document accidents or damage that occur during test-drives. Agents can only write free-text notes. There is no link between test-drive incidents and the service module for repairs, and no automatic status change on the car to prevent it from being sold while damaged.

## User Requirements

- Report incidents only when test-drive status is `completed` (button disabled for `scheduled`, `cancelled`, `no_show`)
- Remove `in_progress` status from test-drives entirely (unused in practice — agents go directly from `scheduled` to `completed`)
- Dedicated tab on TestDriveDetailPage (always visible, empty state when no incident)
- Photos from incident become "before" photos on the auto-created service order
- On car detail page, only the service order appears (no separate incident view)
- Damage zones as free text field (comma-separated), not dropdown
- When car status changes away from `in_compliance`, show confirmation popup to auto-finalize the service order
- One incident per test-drive

## Data Model

### New table: `test_drive_incidents`

```sql
CREATE TABLE public.test_drive_incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dealership_id UUID NOT NULL REFERENCES public.dealerships(id) ON DELETE CASCADE,
    test_drive_id UUID NOT NULL REFERENCES public.test_drives(id) ON DELETE CASCADE,
    car_id UUID NOT NULL REFERENCES public.cars(id) ON DELETE CASCADE,
    reported_by UUID NOT NULL REFERENCES auth.users(id),

    -- Incident details
    description TEXT NOT NULL,
    damage_zones TEXT,                    -- Free text, comma-separated (e.g., "bară față, ușă stânga")
    responsible_party TEXT NOT NULL CHECK (responsible_party IN ('client', 'agent', 'third_party')),

    -- Police & Insurance
    police_report_number TEXT,
    insurance_policy_number TEXT,
    insurance_type TEXT CHECK (insurance_type IN ('RCA', 'CASCO') OR insurance_type IS NULL),
    insurance_company TEXT,

    -- Auto-generated service order link
    service_order_id UUID REFERENCES public.service_orders(id) ON DELETE SET NULL,

    -- Audit
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- One incident per test-drive
    CONSTRAINT unique_incident_per_test_drive UNIQUE (test_drive_id)
);

-- RLS: same dealership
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

-- Indexes
CREATE INDEX idx_test_drive_incidents_dealership ON public.test_drive_incidents(dealership_id);
CREATE INDEX idx_test_drive_incidents_test_drive ON public.test_drive_incidents(test_drive_id);
CREATE INDEX idx_test_drive_incidents_car ON public.test_drive_incidents(car_id);
CREATE INDEX idx_test_drive_incidents_service_order ON public.test_drive_incidents(service_order_id);

-- Auto-update updated_at
CREATE TRIGGER set_updated_at_test_drive_incidents
    BEFORE UPDATE ON public.test_drive_incidents
    FOR EACH ROW
    EXECUTE FUNCTION public.moddatetime(updated_at);
```

### Photos & Documents

Stored in Supabase Storage bucket `incident-files` with paths:
- `{dealership_id}/{incident_id}/photos/{filename}` — incident photos
- `{dealership_id}/{incident_id}/documents/{filename}` — police reports, insurance docs, etc.

References stored in a new table:

```sql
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
```

## UI Design

### 1. TestDriveDetailPage — New "Incident" Tab

**Position:** 7th tab (after "Activitate")

**Empty state (no incident):**
```
[AlertTriangle icon, muted]
"Nu a fost raportat niciun incident pentru acest test-drive."
[Button: "Raportează Incident" (variant destructive/outline)]
```

**Report Incident Dialog:**
- Descriere (textarea, required)
- Zone afectate (text input, placeholder: "ex: bară față, ușă stânga, oglindă dreapta")
- Persoana vinovată (select: Client / Agent / Terță parte, required)
- Nr. dosar poliție (text input, optional)
- Asigurator (text input, optional)
- Tip asigurare (select: RCA / CASCO, optional — visible only if asigurator filled)
- Nr. poliță asigurare (text input, optional — visible only if asigurator filled)
- Poze incident (file upload, multiple, accept images)
- Documente (file upload, multiple, accept pdf/images)

**Filled state (incident exists):**
- Card with incident details (description, zones, responsible party)
- Police & insurance info card (if filled)
- Photo gallery (grid of thumbnails, click to enlarge)
- Documents list (file name + download button)
- Link to generated service order (button: "Vezi Service Order →")
- Edit button (Pencil icon) to modify incident details
- Badge on tab: red dot or "Incident" badge

### 2. TestDrivesList — Incident Indicator

- Red AlertTriangle icon next to test-drives that have an incident
- Visible in both mobile card view and desktop table view

### 3. Car Status Change Confirmation

When a car with `status = in_compliance` is changed to any other status AND has an **active** (non-completed/non-cancelled) service order linked to an incident:

**Confirmation Dialog:**
```
"Mașina are un service order activ generat dintr-un incident de test-drive.
Vrei să finalizezi și service order-ul automat?"

[Button: "Da, finalizează"] [Button: "Nu, doar schimbă statusul"]
```

- "Da" → finalizes service order (status = completed) + changes car status
- "Nu" → changes car status only, service order remains active

## Automatic Actions on Incident Report

When an incident is saved:

1. **Create service order** on `service_orders` table:
   - `car_id` = incident car
   - `client_request` = "Incident test-drive: {incident description}"
   - `internal_notes` = "Zone afectate: {damage_zones}. Generat automat din test-drive #{test_drive_id}"
   - `km_at_reception` = test-drive `km_end` (if available)
   - `reception_date` = NULL (agent schedules with mechanic later)
   - `status` = `scheduled`, `priority` = `normal`

2. **Reference photos** — incident photos are stored once in `incident-files` bucket; service order "before" images reference the same URLs (no physical copy, no duplicate storage)

3. **Update car status** to `in_compliance`

4. **Log activity** on the test-drive: "Incident raportat — service order creat automat"

5. **Update test-drive** with a visual indicator (for list views)

## Hook: `useTestDriveIncident`

```typescript
interface TestDriveIncident {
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
  attachments: IncidentAttachment[];
}

interface IncidentAttachment {
  id: string;
  file_type: 'photo' | 'document';
  file_name: string;
  file_url: string;
}

// Functions:
useTestDriveIncident(testDriveId) → { incident, isLoading }
useCreateIncident() → mutation (creates incident + service order + updates car status)
useUpdateIncident() → mutation (updates incident details)
useUploadIncidentFile() → mutation (upload photo or document)
useDeleteIncidentFile() → mutation (delete attachment)
```

## Files to Create/Modify

### New files:
- `supabase/migrations/20260319200000_create_test_drive_incidents.sql`
- `src/hooks/useTestDriveIncident.ts`
- `src/components/test-drives/TestDriveIncidentTab.tsx`
- `src/components/test-drives/IncidentReportDialog.tsx`

### Modified files:
- `src/pages/test-drives/TestDriveDetailPage.tsx` — add Incident tab
- `src/components/test-drives/TestDrivesList.tsx` — add incident indicator icon
- `src/lib/queryKeys.ts` — add `testDriveIncident` and `incidentAttachments` keys
- `src/hooks/useCars.ts` — add `useCarStatusChangeWithIncidentCheck` hook that wraps status updates with confirmation dialog when car has active incident-linked service order

### Edge cases:
- **Car already `in_compliance`**: incident still created, no status change needed, show info toast
- **Service order deleted manually**: incident shows warning "Service order-ul asociat a fost șters" with option to recreate
- **Test-drive deletion**: cascades to incident deletion; orphaned service order remains (acceptable — service order has independent value for repair tracking)
- **Incident deletion**: not supported in UI (incidents are permanent records); only editable

## Out of Scope

- Pre-drive car inventory/inspection checklist
- Car value impact calculation
- Insurance claim workflow/tracking beyond basic info storage
- Severity levels
- GPS/location tracking
- Digital signatures
- Car diagram with clickable zones (zones are free text)
