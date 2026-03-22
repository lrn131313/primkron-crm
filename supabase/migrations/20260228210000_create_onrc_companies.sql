-- ONRC companies dataset (data.gov.ro) - local fallback for CUI lookup when ANAF is down
-- ~2M rows, updated monthly via scripts/import-onrc.sh

CREATE TABLE IF NOT EXISTS onrc_companies (
  cui BIGINT PRIMARY KEY,
  denumire TEXT NOT NULL,
  cod_inmatriculare TEXT,
  judet TEXT,
  localitate TEXT,
  strada TEXT,
  numar TEXT,
  bloc TEXT,
  cod_postal TEXT,
  sector TEXT,
  completare TEXT
);

-- No RLS - this is public reference data, read-only
-- Access is only from edge functions using service_role key
COMMENT ON TABLE onrc_companies IS 'ONRC company registry - fallback for ANAF CUI lookup';
