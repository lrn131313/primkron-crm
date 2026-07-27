-- Două coloane de bani ratate de prima trecere, fiindcă tiparul de căutare era
-- doar în engleză, iar schema amestecă engleza cu româna.
comment on column public.customers.buget is 'LEI. Bugetul declarat de client — formular: „Buget (RON)".';
comment on column public.contracts.down_payment is 'EURO. Avans din sale_price, pe același contract.';
