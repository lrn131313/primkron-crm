/* Conturile PRIMKRON spun în ce monedă sunt.
 *
 * Pe factură eticheta poartă moneda doar dacă o ştie contul — „IBAN (RON):"
 * faţă de „IBAN:". Nu se ghiceşte nicăieri în cod: un IBAN nu-şi poartă moneda
 * în cifre, iar un cont etichetat greşit trimite banii pe drumul scump.
 *
 * Cele două conturi PRIMKRON (BCR şi Banca Transilvania) au intrat printr-o
 * migrare, fără rubrica de monedă — conturile dealerilor o primesc de la
 * configurare, care scrie 'RON' pentru toate. Facturile de abonament se emit
 * exclusiv în lei (`currency := 'RON'`, scris în emitent), deci rubrica se
 * completează cu ce e deja adevărat, nu cu o presupunere.
 *
 * Aşa arată şi macheta aprobată de owner pe 20 aug 2026.
 */
update public.dealerships
   set bank_accounts = (
         select jsonb_agg(
                  case when cont ? 'currency' then cont
                       else cont || jsonb_build_object('currency', 'RON') end
                  order by ord)
           from jsonb_array_elements(bank_accounts) with ordinality as t(cont, ord))
 where is_platform
   and exists (select 1 from jsonb_array_elements(bank_accounts) c where not (c ? 'currency'));
