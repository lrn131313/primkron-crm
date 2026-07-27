-- Adăugarea parametrului cu `default null` a creat o SUPRAÎNCĂRCARE, nu o
-- înlocuire: vechea `get_invoice_kpis(uuid, date, date)` rămăsese în bază,
-- încă scădea euro din lei, și în plus era apelabilă de rolul `anon`.
-- O funcție greșită care supraviețuiește „reparării" e mai periculoasă decât
-- una greșită pe care o știi acolo.
--
-- După drop, apelurile cu 3 argumente se rezolvă spre versiunea nouă prin
-- valoarea implicită a parametrului de curs.
drop function if exists public.get_invoice_kpis(uuid, date, date);
