-- Rename pipeline stages to VeloDesk-style (7 stages instead of 8)
-- Mapping: prospect→nou, qualified→contactat, needs_analysis→interesat,
--          presentation→oferta_trimisa, negotiation→negociere,
--          closing→negociere (merged), closed_won→castigat, closed_lost→pierdut

-- Step 1: Drop the old CHECK constraint
ALTER TABLE public.sales_pipeline DROP CONSTRAINT IF EXISTS sales_pipeline_stage_check;

-- Step 2: Rename stage values in existing data
UPDATE public.sales_pipeline SET stage = 'nou' WHERE stage = 'prospect';
UPDATE public.sales_pipeline SET stage = 'contactat' WHERE stage = 'qualified';
UPDATE public.sales_pipeline SET stage = 'interesat' WHERE stage = 'needs_analysis';
UPDATE public.sales_pipeline SET stage = 'oferta_trimisa' WHERE stage = 'presentation';
UPDATE public.sales_pipeline SET stage = 'negociere' WHERE stage = 'negotiation';
-- Merge 'closing' into 'negociere' (closest equivalent)
UPDATE public.sales_pipeline SET stage = 'negociere' WHERE stage = 'closing';
UPDATE public.sales_pipeline SET stage = 'castigat' WHERE stage = 'closed_won';
UPDATE public.sales_pipeline SET stage = 'pierdut' WHERE stage = 'closed_lost';

-- Step 3: Add new CHECK constraint with 7 stages
ALTER TABLE public.sales_pipeline
  ADD CONSTRAINT sales_pipeline_stage_check
  CHECK (stage IN ('nou', 'contactat', 'interesat', 'oferta_trimisa', 'negociere', 'castigat', 'pierdut'));
