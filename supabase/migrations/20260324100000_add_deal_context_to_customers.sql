-- Deal Context fields on customers table
-- Captures agent-relevant sales context: interest, budget, financing, trade-in, competitor, timeline

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS model_interes TEXT,
  ADD COLUMN IF NOT EXISTS buget NUMERIC,
  ADD COLUMN IF NOT EXISTS tip_finantare TEXT CHECK (tip_finantare IN ('cash', 'leasing', 'credit_auto', 'rate_dealer')),
  ADD COLUMN IF NOT EXISTS trade_in BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS trade_in_descriere TEXT,
  ADD COLUMN IF NOT EXISTS competitor TEXT,
  ADD COLUMN IF NOT EXISTS data_estimata_cumparare DATE;

COMMENT ON COLUMN customers.model_interes IS 'Modelul de mașină de interes (ex: Dacia Logan 2024, Toyota Yaris)';
COMMENT ON COLUMN customers.buget IS 'Bugetul estimat al clientului în RON';
COMMENT ON COLUMN customers.tip_finantare IS 'Modalitatea preferată de finanțare: cash, leasing, credit_auto, rate_dealer';
COMMENT ON COLUMN customers.trade_in IS 'Clientul dorește să dea o mașină la schimb';
COMMENT ON COLUMN customers.trade_in_descriere IS 'Detalii despre mașina de trade-in (ex: Dacia Logan 2018, 80.000 km)';
COMMENT ON COLUMN customers.competitor IS 'Alt dealer/brand la care clientul se mai uită';
COMMENT ON COLUMN customers.data_estimata_cumparare IS 'Data estimată pentru finalizarea achiziției';
