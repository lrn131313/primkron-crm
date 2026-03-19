-- Backfill: copy cnp_cui data into separated cnp/cui columns for existing rows
-- Also backfill representative_name into representative_first_name/representative_last_name

-- Individual customers: cnp_cui → cnp
UPDATE customers
SET cnp = cnp_cui
WHERE customer_type = 'individual'
  AND cnp IS NULL
  AND cnp_cui IS NOT NULL;

-- Business customers: cnp_cui → cui
UPDATE customers
SET cui = cnp_cui
WHERE customer_type = 'business'
  AND cui IS NULL
  AND cnp_cui IS NOT NULL;

-- Representative name split: representative_name → first_name + last_name
-- Only for business customers who have representative_name but not the split fields
UPDATE customers
SET
  representative_first_name = CASE
    WHEN array_length(string_to_array(trim(representative_name), ' '), 1) > 1
    THEN array_to_string((string_to_array(trim(representative_name), ' '))[1:array_length(string_to_array(trim(representative_name), ' '), 1) - 1], ' ')
    ELSE trim(representative_name)
  END,
  representative_last_name = CASE
    WHEN array_length(string_to_array(trim(representative_name), ' '), 1) > 1
    THEN (string_to_array(trim(representative_name), ' '))[array_length(string_to_array(trim(representative_name), ' '), 1)]
    ELSE NULL
  END
WHERE customer_type = 'business'
  AND representative_name IS NOT NULL
  AND representative_name != ''
  AND representative_first_name IS NULL
  AND representative_last_name IS NULL;
