-- Add detailed ITP/RCA fields per PRD VeloDesk §4
-- ITP: certificate number
-- RCA: insurer name, policy number
ALTER TABLE cars
  ADD COLUMN IF NOT EXISTS itp_certificate_number text,
  ADD COLUMN IF NOT EXISTS rca_insurer text,
  ADD COLUMN IF NOT EXISTS rca_policy_number text;

COMMENT ON COLUMN cars.itp_certificate_number IS 'Număr certificat ITP';
COMMENT ON COLUMN cars.rca_insurer IS 'Asigurător RCA';
COMMENT ON COLUMN cars.rca_policy_number IS 'Număr poliță RCA';
