-- Add a free-text `battery` field to cars (battery chemistry/type, e.g.
-- "LFP – Litiu-fier-fosfat"). Surfaced in the car form (Technical Specs tab),
-- the car details "Specificații" section, and as the `car.battery` chip that
-- fills the "Baterie" cell of the Anexă 1 / Ofertă spec table (previously a
-- static dotted blank — the draft marks it dynamic). Nullable; non-EV cars
-- simply leave it empty.
ALTER TABLE public.cars ADD COLUMN IF NOT EXISTS battery text;
