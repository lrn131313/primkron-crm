-- Slice 1 Task 1.2 created `dealership_features_dealership_code_uniq` but
-- the table already had `dealership_features_dealership_id_feature_code_key`
-- (auto-named unique constraint from the original table DDL). They cover
-- the same (dealership_id, feature_code) tuple. Drop the redundant one
-- to clear the `duplicate_index` advisor finding.

DROP INDEX IF EXISTS public.dealership_features_dealership_code_uniq;
