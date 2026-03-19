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
    EXECUTE FUNCTION extensions.moddatetime(updated_at);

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
