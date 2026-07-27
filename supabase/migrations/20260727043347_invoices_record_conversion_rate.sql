-- `createInvoiceDataFromSale` copia `sales.sale_price` (EURO) direct în
-- `invoices.total_with_vat`, `total_without_vat`, `vat_total` și în liniile
-- facturii — coloane care, prin `invoices.currency` (implicit „RON"), se
-- declară în LEI. Măsurat: raportul factură/vânzare e 1,000 pe toate facturile
-- generate din vânzări. O vânzare de 45.000 € devenea o factură de 45.000 lei.
--
-- Nu e o problemă de afișare: e suma de pe un document fiscal care pleacă la
-- ANAF prin e-Factura.
--
-- Conversia se face acum la creare, cu cursul BNR. Cursul se ÎNGHEAȚĂ aici,
-- fiindcă o factură e un document fiscal: contabilul trebuie să poată reface
-- cifra peste doi ani, iar cursul de atunci nu-l mai are nimeni. Coloana e
-- NULL pentru facturile emise direct în lei, unde nu s-a convertit nimic.
alter table public.invoices
  add column if not exists exchange_rate_used numeric;

comment on column public.invoices.exchange_rate_used is
  'Cursul EUR→RON folosit la conversia sumelor din vânzare (euro) în moneda facturii. NULL când nu s-a convertit nimic. Îngheţat la emitere — un document fiscal trebuie să poată fi refăcut.';

comment on column public.invoices.currency is
  'Moneda ÎN CARE SE EMITE factura. Sumele din total_* și din invoice_lines sunt în ACEASTĂ monedă. Atenție: vânzarea sursă (sales.sale_price) e în EURO — conversia se face la creare, iar cursul se scrie în exchange_rate_used.';
