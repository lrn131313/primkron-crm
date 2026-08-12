-- Pleacă vechea numerotare GLOBALĂ de facturi: o singură carneţică pentru tot târgul.
--
-- `generate_invoice_number()` scria numere de forma `INV-2026-000123`, luate
-- dintr-o secvenţă unică — `invoice_number_seq` — **comună tuturor dealerilor**.
--
-- Comparaţie: e ca şi cum toate showroom-urile din ţară ar rupe bonuri din
-- acelaşi carnet. Fiecare primeşte numere care sar (1, 4, 9…), iar numărul lui
-- 7 e la altcineva. Legea cere fiecărei firme un şir propriu, continuu.
--
-- A fost înlocuită de seriile pe dealer (`invoice_series` +
-- `_atribuie_numar_din_serie`), dar a rămas în bază. Măsurat pe 12 aug 2026:
--   · 0 declanşatoare legate de ea
--   · 0 funcţii care o cheamă
--   · 0 dependenţe înregistrate
--   · 0 facturi cu tiparul `INV-%`
--   · 0 referinţe în codul aplicaţiei
--   · nicio coloană nu foloseşte secvenţa ca valoare implicită
--
-- Deci nu şterge nimic viu. Motivul pentru care pleacă, în loc să fie doar
-- reparată: retează şi ea numerele (vezi migrarea `lpad_taie_numerele_mari`),
-- dar o reparaţie de umplere ar face-o să pară în regulă — şi o funcţie care
-- arată curat e mult mai uşor de re-legat din greşeală. Atunci doi dealeri ar
-- primi acelaşi număr de factură.
--
-- Se poate întoarce oricând din istoricul git, dacă se dovedeşte că greşim.

drop function if exists public.generate_invoice_number();
drop sequence if exists public.invoice_number_seq;
