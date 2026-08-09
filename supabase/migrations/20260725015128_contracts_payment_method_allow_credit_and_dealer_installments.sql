-- RECUPERATĂ DIN BAZĂ pe 9 aug 2026.
--
-- Migrarea asta a fost aplicată prin API/MCP, care NU scrie fişierul pe disc.
-- Era înscrisă în `supabase_migrations.schema_migrations` fără corespondent
-- local, deci o reconstruire a bazei de la zero ar fi sărit-o.
-- Conţinutul e exact ce s-a aplicat, luat din coloana `statements`.

-- The document wizard has offered „Credit bancar" (credit_bancar) and „Rate
-- dealer" (rate_dealer) since the financial step shipped, but the CHECK never
-- allowed them: picking either raised 23514 on save for EVERY financial
-- document type (oferta / cvc_cadru / cvc_national / anexa_spec). Proven
-- empirically 2026-07-25 with a real insert.
--
-- Both are legitimate Romanian dealership payment methods, so the allowlist is
-- widened to match the UI (user decision 2026-07-25) instead of cutting the
-- options. 'financing' and 'rate' stay allowed: legacy values that older rows
-- and the label maps still reference.
alter table public.contracts drop constraint if exists contracts_payment_method_check;

alter table public.contracts
  add constraint contracts_payment_method_check
  check (
    payment_method is null
    or payment_method = any (array[
      'cash'::text,           -- Numerar
      'bank_transfer'::text,  -- Transfer bancar
      'leasing'::text,        -- Leasing
      'credit_bancar'::text,  -- Credit bancar  (nou 2026-07-25)
      'rate_dealer'::text,    -- Rate dealer    (nou 2026-07-25)
      'financing'::text,      -- Finanțare      (legacy)
      'rate'::text            -- Rate           (legacy)
    ])
  );;
