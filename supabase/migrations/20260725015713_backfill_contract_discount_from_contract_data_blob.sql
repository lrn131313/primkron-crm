-- RECUPERATĂ DIN BAZĂ pe 9 aug 2026.
--
-- Migrarea asta a fost aplicată prin API/MCP, care NU scrie fişierul pe disc.
-- Era înscrisă în `supabase_migrations.schema_migrations` fără corespondent
-- local, deci o reconstruire a bazei de la zero ar fi sărit-o.
-- Conţinutul e exact ce s-a aplicat, luat din coloana `statements`.

-- Until 2026-07-25 the document wizard stored the negotiated discount in
-- `contract_data->>'discount'` while the `sale.discount` chip (and the whole
-- document/PDF path) reads the `contracts.discount` COLUMN — which nothing ever
-- wrote, so every document printed „0 €". The app now writes the column; this
-- backfills the rows created by the old wizard so their documents stop lying.
--
-- Only rows whose column is still at the 0 default are touched: a non-zero
-- column means the new path already wrote it and wins.
update public.contracts
   set discount = (contract_data->>'discount')::numeric
 where contract_data ? 'discount'
   and (contract_data->>'discount') ~ '^[0-9]+(\.[0-9]+)?$'
   and coalesce(discount, 0) = 0;

-- The blob key is left in place on purpose: `body_html` of already-generated
-- documents froze „0 €" as text, so the blob stays as the audit trail of what
-- the dealer originally typed. New writes go to the column only.;
