-- 1. Adaugare coloane noi pentru modulul de contracte
ALTER TABLE contracts
ADD COLUMN IF NOT EXISTS document_type TEXT NOT NULL DEFAULT 'cvcs';

ALTER TABLE contracts
ADD COLUMN IF NOT EXISTS document_number TEXT;

ALTER TABLE contracts
ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE contracts
ADD COLUMN IF NOT EXISTS test_drive_date TIMESTAMP WITH TIME ZONE;

ALTER TABLE contracts
ADD COLUMN IF NOT EXISTS test_drive_route TEXT;

-- 2. Facem car_id optional (pentru documente care nu necesita masina, ex: Cerere Atestare Fiscala)
ALTER TABLE contracts
ALTER COLUMN car_id DROP NOT NULL;

-- 3. Index pentru filtrare rapida
CREATE INDEX IF NOT EXISTS idx_contracts_document_type ON contracts(document_type);
CREATE INDEX IF NOT EXISTS idx_contracts_status ON contracts(status);