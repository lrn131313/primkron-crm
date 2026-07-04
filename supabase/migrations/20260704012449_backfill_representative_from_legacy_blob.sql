-- The pre-2026-07-04 onboarding wrote the legal representative into the
-- dead dealership_settings.contract_template blob (contact_person_*), so
-- existing tenants print „Reprezentată prin — în calitate de —" on
-- contracts. One-time backfill: copy blob → dealerships.representative_*
-- where the columns are still NULL (currently exactly one real tenant,
-- HardTech Motors). New tenants collect these in onboarding step 2.
UPDATE public.dealerships d
   SET representative_name  = COALESCE(d.representative_name,  NULLIF(ds.contract_template->>'contact_person_name', '')),
       representative_title = COALESCE(d.representative_title, NULLIF(ds.contract_template->>'contact_person_role', ''))
  FROM public.dealership_settings ds
 WHERE ds.dealership_id = d.id
   AND (d.representative_name IS NULL OR d.representative_title IS NULL)
   AND (NULLIF(ds.contract_template->>'contact_person_name', '') IS NOT NULL
     OR NULLIF(ds.contract_template->>'contact_person_role', '') IS NOT NULL);
