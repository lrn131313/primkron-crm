/* Pe factură apar TOATE conturile bancare, nu doar primul.
 *
 * ## Ce se vedea
 *
 * PRIMKRON are două conturi — BCR şi Banca Transilvania. Măsurat azi, cerând
 * previzualizarea facturii de abonament a HardTech:
 *
 *     îngheţat pe factură : RO36RNCB… (BCR)
 *     în firmă            : RO36RNCB… (BCR) ŞI RO71BTRL… (Banca Transilvania)
 *
 * Al doilea cont nu ajungea niciodată pe hârtie. Cine plăteşte prin BT vede un
 * singur IBAN şi face un transfer inter-bancar în plus — sau, mai rău, sună să
 * întrebe.
 *
 * Hotărârea ownerului, 20 aug 2026: „Pe factura vor aparea ambele conturi
 * bancare."
 *
 * ## De ce o coloană NOUĂ şi nu o listă în locul celei vechi
 *
 * `supplier_iban` şi `supplier_bank` stau deja scrise pe facturi emise. Un act
 * emis nu se rescrie — nici măcar ca să-l facem mai frumos. Aşa că lista nouă
 * se adaugă lângă ele: facturile vechi se tipăresc mai departe din cele două
 * rubrici, cele noi din listă.
 *
 * Coloana e o POZĂ, ca tot antetul: firma îşi poate schimba conturile (prin
 * echipa Primkron), dar o factură din august se retipăreşte în decembrie cu
 * conturile din august.
 */
alter table public.invoices
  add column supplier_bank_accounts jsonb;

comment on column public.invoices.supplier_bank_accounts is
  'Poza TUTUROR conturilor bancare ale furnizorului la emitere: [{iban, bank_name, bank_branch, currency}]. Gol pe facturile de dinainte de 20 aug 2026 — acolo se citesc supplier_iban/supplier_bank.';
