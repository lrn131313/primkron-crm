-- Add missing fields for contract templates alignment with DOCX templates

-- Cars: Certificat de Autenticitate (required by CVC contract Art. 3.3)
ALTER TABLE cars
  ADD COLUMN IF NOT EXISTS certificat_autenticitate_seria TEXT,
  ADD COLUMN IF NOT EXISTS certificat_autenticitate_numar TEXT;

-- Contracts: Offer benefits package (required by Oferta template "Pachet Beneficii")
ALTER TABLE contracts
  ADD COLUMN IF NOT EXISTS offer_benefits TEXT[];
