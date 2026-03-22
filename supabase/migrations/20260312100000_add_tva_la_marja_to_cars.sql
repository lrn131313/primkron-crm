-- Add TVA la marja column to cars table
ALTER TABLE cars ADD COLUMN IF NOT EXISTS tva_la_marja boolean DEFAULT false;
