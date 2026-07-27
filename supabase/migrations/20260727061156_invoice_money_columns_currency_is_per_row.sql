-- Corectură la `money_columns_declare_currency` (de acum câteva ore): acolo am
-- scris „LEI" pe totalurile și liniile facturii, ceea ce era adevărat DOAR
-- fiindcă toate cele 16 facturi erau marcate RON — nu fiindcă ar fi fost o
-- regulă. De când trigger-ul declară `currency='EUR'` pe facturile din vânzări,
-- unitatea e pe rând.
--
-- Exact greșeala pe care registrul trebuia s-o prevină: o unitate scrisă pe
-- baza datelor de azi, nu a regulii. `received_invoices` rămâne LEI — sunt
-- facturi primite prin e-Factura, unde moneda vine din XML-ul furnizorului
-- (coloană separată n-avem, iar toate cele existente sunt interne).

comment on column public.invoices.total_without_vat is
  'Moneda e pe rând, în invoices.currency (RON sau EUR). NU presupune lei: facturile generate din vânzări sunt în EURO.';
comment on column public.invoices.vat_total is
  'Moneda e pe rând, în invoices.currency.';
comment on column public.invoices.total_with_vat is
  'Moneda e pe rând, în invoices.currency.';

comment on column public.invoice_lines.unit_price is
  'Moneda facturii-părinte (invoices.currency), nu neapărat lei.';
comment on column public.invoice_lines.line_total is
  'Moneda facturii-părinte (invoices.currency).';
comment on column public.invoice_lines.discount_amount is
  'Moneda facturii-părinte (invoices.currency).';
comment on column public.invoice_lines.vat_amount is
  'Moneda facturii-părinte (invoices.currency).';
