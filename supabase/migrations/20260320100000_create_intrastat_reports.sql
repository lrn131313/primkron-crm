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
