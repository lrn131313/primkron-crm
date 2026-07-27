-- Baza nu spunea nicăieri în ce monedă e o sumă. Din 62 de coloane numerice de
-- bani, UNA singură își numea unitatea într-un comentariu. „Preț" nu are unitate,
-- iar 15.500 nu are unitate — așa că fiecare formulă a trebuit să ghicească.
--
-- Comentariile de mai jos sunt versiunea din bază a registrului din
-- src/lib/money/currencyRegistry.ts. Cine deschide tabelul în orice unealtă
-- (psql, Studio, un client SQL) vede unitatea lângă coloană.

comment on column public.cars.price_ron is 'LEI. Preț de achiziție — formular: „Preț Achiziție (RON)".';
comment on column public.cars.total_cost is 'LEI. GENERATED = price_ron + toate cost_*. NU se scade direct din list_price (euro).';
comment on column public.cars.list_price is 'EURO. Preț de vânzare — formular: „Preț Vânzare (EUR)".';
comment on column public.cars.msrp is 'EURO. Formular: „MSRP (EUR)".';
comment on column public.cars.trade_in_value is 'LEI. Formular: „Valoare la Schimb (RON)".';
comment on column public.cars.market_value_estimated is 'LEI. Formular: „Valoare Estimată Piață (RON)".';

comment on column public.cars.cost_transport is 'LEI. Însumat în total_cost.';
comment on column public.cars.cost_detailing is 'LEI. Însumat în total_cost.';
comment on column public.cars.cost_tires is 'LEI. Însumat în total_cost.';
comment on column public.cars.cost_maintenance is 'LEI. Însumat în total_cost.';
comment on column public.cars.cost_reconditioning is 'LEI. Însumat în total_cost.';
comment on column public.cars.cost_other is 'LEI. Însumat în total_cost.';
comment on column public.cars.cost_other_2 is 'LEI. Însumat în total_cost.';
comment on column public.cars.cost_other_3 is 'LEI. Însumat în total_cost.';
comment on column public.cars.cost_buyer_commission is 'LEI. Însumat în total_cost.';
comment on column public.cars.cost_ad_platform is 'LEI. Însumat în total_cost.';
comment on column public.cars.cost_tv is 'LEI. Însumat în total_cost.';
comment on column public.cars.cost_rar is 'LEI. Însumat în total_cost.';
comment on column public.cars.cost_temp_plates is 'LEI. Însumat în total_cost.';
comment on column public.cars.cost_rca is 'LEI. Însumat în total_cost.';
comment on column public.cars.cost_warranty is 'LEI. Însumat în total_cost.';
comment on column public.cars.cost_sale_commission is 'LEI. Însumat în total_cost.';

comment on column public.car_price_history.old_price is 'EURO. Istoricul lui cars.list_price.';
comment on column public.car_price_history.new_price is 'EURO. Istoricul lui cars.list_price.';

comment on column public.contracts.sale_price is 'EURO. Prețul tipărit pe document.';
comment on column public.contracts.discount is 'EURO. list_price_at_signing − sale_price.';
comment on column public.contracts.list_price_at_signing is 'EURO. Prețul de listă tipărit pe ACEST document (chip car.list_price). Moștenit din cars.list_price la creare, corectabil cât documentul e ciornă, înghețat la generare.';
comment on column public.contracts.cost_at_signing is 'LEI. Poza lui cars.total_cost la creare — imutabilă, e baza marjei. ATENȚIE: sale_price e în EURO; marja cere conversie, nu scădere directă.';

comment on column public.sales.sale_price is 'EURO. Copiat din cars.list_price; tipărit în contract prin formatContractPriceEUR.';
comment on column public.sales.discount_amount is 'EURO.';
comment on column public.sales.remaining_amount is 'EURO. sale_price − total_paid.';
comment on column public.sales.total_paid is 'EURO. Rulaj din sale_payments.amount.';
comment on column public.sales.trade_in_value is 'EURO. Se scade din sale_price.';
comment on column public.sales.monthly_rate is 'EURO. Rata lunară a clientului.';
comment on column public.sale_payments.amount is 'EURO. Se rulează în sales.total_paid.';

comment on column public.car_reservations.deposit_amount is 'EURO. Avans din prețul de vânzare.';
comment on column public.sales_pipeline.expected_price is 'EURO. Preț de vânzare așteptat.';
comment on column public.agent_targets.target_value is 'EURO. Comparat cu sales.sale_price.';

comment on column public.invoices.total_without_vat is 'LEI. e-Factura ANAF — intern se emite în lei.';
comment on column public.invoices.vat_total is 'LEI. e-Factura ANAF.';
comment on column public.invoices.total_with_vat is 'LEI. e-Factura ANAF.';
comment on column public.received_invoices.total_without_vat is 'LEI. e-Factura ANAF.';
comment on column public.received_invoices.vat_total is 'LEI. e-Factura ANAF.';
comment on column public.received_invoices.total_with_vat is 'LEI. e-Factura ANAF.';
comment on column public.invoice_lines.unit_price is 'LEI. Aceeași unitate cu totalul facturii.';
comment on column public.invoice_lines.line_total is 'LEI.';
comment on column public.invoice_lines.discount_amount is 'LEI.';
comment on column public.invoice_lines.vat_amount is 'LEI.';

comment on column public.service_orders.total_amount is 'Moneda e pe rând, în service_orders.currency (+ exchange_rate). Singurul modul care a modelat-o corect de la început.';
comment on column public.service_orders.labor_total is 'Moneda e pe rând, în service_orders.currency.';
comment on column public.service_orders.parts_total is 'Moneda e pe rând, în service_orders.currency.';
comment on column public.service_items.unit_price is 'Moneda comenzii de service (service_orders.currency).';
comment on column public.service_items.total_price is 'Moneda comenzii de service (service_orders.currency).';
comment on column public.service_parts.unit_price is 'Moneda comenzii de service (service_orders.currency).';
comment on column public.service_parts.total_price is 'Moneda comenzii de service (service_orders.currency).';

comment on column public.intrastat_reports.total_value is 'LEI. Raportare statistică.';
comment on column public.subscription_plans.price_ron is 'LEI.';
comment on column public.subscription_plans.price_eur is 'EURO.';

-- View-ul `active_inventory_with_profit` calcula `list_price - total_cost`,
-- adică EURO minus LEI, și expunea rezultatul ca „potential_profit" +
-- „profit_margin_percentage". Formula a fost copiată fidel prin patru migrări
-- succesive fără ca cineva s-o citească.
--
-- Se ȘTERGE, nu se repară: profitul corect cere cursul zilei, pe care baza nu-l
-- are, iar view-ul are ZERO consumatori — verificat în cod (0 referințe), în
-- pg_depend (0 view-uri dependente) și în pg_proc (0 funcții). Un număr greșit
-- expus prin PostgREST, pe care următorul om îl va crede fiindcă „e view în
-- bază", e mai rău decât lipsa lui. Marja se calculează în aplicație, cu cursul
-- BNR curent — vezi marginRon() din src/lib/money.
drop view if exists public.active_inventory_with_profit;
