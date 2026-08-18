-- Factura îşi îngheaţă TOT antetul furnizorului, nu doar o parte.
--
-- ## Ce se vedea
--
-- Factura fotografiază la creare numele, CUI-ul, adresa, IBAN-ul şi banca
-- (`supplier_*`). Trei lucruri lipseau însă din poză şi se citeau din firma VIE
-- de fiecare dată când se deschidea hârtia: **sigla, capitalul social şi lista
-- de conturi**.
--
-- Urmarea: o factură din iunie, retipărită în decembrie, ieşea cu capitalul
-- social de ACUM şi cu sigla de ACUM. Un act fiscal trebuie să poată fi refăcut
-- peste ani cu aceleaşi cifre — la fel ca la curs, care se îngheaţă la emitere.
--
-- Comparaţie: e ca şi cum ai fotocopia un contract vechi, dar antetul s-ar
-- schimba singur cu sigla de azi. Hârtia arată la fel de oficial, doar că nu mai
-- e aceeaşi hârtie.
--
-- ## Ce NU se adaugă
--
-- O coloană pentru lista de conturi. Factura are deja `supplier_iban` şi
-- `supplier_bank` — contul PRINCIPAL, îngheţat la creare. Owner a cerut explicit
-- „doar un IBAN" pe factură (9 aug 2026), deci lista vie nu mai e citită deloc.
-- Mai puţine coloane, aceeaşi hârtie.
--
-- ## Rândurile vechi
--
-- Rămân neatinse şi fără valoare — n-au purtat niciodată datele astea, iar o
-- migrare care le-ar umple ar GHICI (regulă de proiect: fără arheologie de
-- date). Pe ele, rubricile pur şi simplu nu se tipăresc. Măsurat: toate cele 23
-- de facturi din bază sunt de probă, niciuna reală.

alter table public.invoices
  add column if not exists supplier_capital_social numeric,
  add column if not exists supplier_logo_url text;

comment on column public.invoices.supplier_capital_social is
  'POZA capitalului social la crearea facturii. Obligatoriu pe documentele unui SRL — L31/1990 art. 74. Se citea din firma vie, deci o factură veche se retipărea cu cifra de azi.';
comment on column public.invoices.supplier_logo_url is
  'POZA siglei la crearea facturii. Se citea din firma vie, deci o factură veche se retipărea cu sigla de azi.';
