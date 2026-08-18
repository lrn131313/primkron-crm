import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { useFullDealershipData } from '@/hooks/useDealershipSettings';
import { getInvoiceTypeLabel, type InvoiceWithLines } from '@/hooks/useInvoices';
import { parseBankAccounts } from '@/lib/bankAccounts';
import { MENTIUNE_MARJA } from '@/lib/fiscal/regimMarja';
import { invoiceCurrency } from '@/lib/money';

interface InvoicePreviewProps {
  invoice: InvoiceWithLines;
}

/**
 * Factura, aşa cum o vede clientul.
 *
 * # De ce arată exact aşa
 *
 * Aşezarea e copiată după DOUĂ facturi reale trimise de owner pe 9 aug 2026 —
 * HTM 0230 (regim de marjă) şi HTM 0242 (regim normal), emise de programul lor
 * de contabilitate. Cerinţa a fost „designul facturii să fie ca în cele două".
 *
 * Nu e o preferinţă de stil: clientul dealerului a primit ani la rând hârtia
 * aia. Dacă factura din CRM arată altfel, primul gând al clientului e că e alt
 * document, nu că e alt program.
 *
 * # Ce diferă între cele două regimuri
 *
 * | | regim normal | regim de marjă |
 * |---|---|---|
 * | antet, sus-dreapta | „Cota TVA (21% - Normala)" | „Cota TVA (TVA Inclus)" |
 * | coloana TVA | cifra | MENŢIUNEA art. 312 |
 * | preţul din linie | fără TVA | cu TVA inclus |
 * | subtotal TVA | suma | 0.00 |
 *
 * # De unde vin datele
 *
 * Sumele şi părţile vin din POZA de pe factură (`supplier_*`, `customer_*`),
 * îngheţată la emitere — aşa trebuie, altfel o factură din iunie s-ar
 * re-tipări cu adresa de azi.
 *
 * 🟥 Trei lucruri NU sunt în poză şi se citesc din firma vie: logo-ul,
 * capitalul social şi al doilea cont bancar. Pentru o previzualizare e
 * acceptabil; înainte ca PDF-ul să fie arhivat ca act, ar trebui şi ele
 * îngheţate pe factură.
 */
/**
 * Cifrele din tabel se scriu GOALE, fără monedă — exact ca pe HTM 0230/0242,
 * unde moneda e anunţată o dată, în capul coloanei. `useCurrencyFormat` ar
 * lipi „RON" la fiecare celulă şi ar umple hârtia de zgomot.
 *
 * Fără separator de mii şi cu punct la zecimale, tot ca pe original. (Şi
 * ocoleşte capcana cu spaţiul insecabil pe care-l pune `Intl`.)
 */
function nr(v: number | null | undefined): string {
  return (v ?? 0).toFixed(2);
}

export function InvoicePreview({ invoice }: InvoicePreviewProps) {
  const { data: firmaVie } = useFullDealershipData();

  // Toate sumele de pe factură sunt exprimate în moneda FACTURII, nu în lei:
  // cele generate automat din vânzări sunt în euro (`sales.sale_price`).
  const moneda = invoiceCurrency(invoice.currency);
  const lines = invoice.invoice_lines || [];

  // Steagul vine de pe factură, îngheţat la emitere — nu se recalculează din
  // maşină, fiindcă regimul se decide o dată şi rămâne pe act.
  const esteMarja = invoice.regim_marja === true;

  // 🟥 Regimurile fără TVA sunt DOUĂ, nu unul. Aici se ştia doar de marjă, iar
  // o firmă NEPLĂTITOARE de TVA (art. 310) tipărea „Cota TVA (0% - Normala)" şi
  // o coloană de `0.00` — fără menţiunea pe care art. 319 alin. (20) lit. l) o
  // cere pe hârtie. Menţiunea o scrie baza în `invoices.notes`
  // (`regimul_de_tva_al_facturii`); ecranul o CITEŞTE, nu o compune, ca hârtia
  // (`api/_pdf/templates/invoice/factura.html`) să nu poată spune altceva.
  const mentiune = (invoice.notes ?? '').trim() || null;
  const faraTva = Number(invoice.vat_total ?? 0) === 0;
  const mentiuneInLocDeCifra = esteMarja || (faraTva && mentiune !== null);

  // Cotele chiar folosite pe linii. Fără TVA nu există niciuna de arătat.
  const cotaAfisata = lines.find((l) => l.vat_rate > 0)?.vat_rate ?? null;

  const conturi = parseBankAccounts(firmaVie?.dealership?.bank_accounts);
  const capitalSocial = firmaVie?.dealership?.capital_social ?? null;
  const logo = firmaVie?.settings?.logo_url ?? null;

  const adresaFurnizor = [invoice.supplier_address, invoice.supplier_city, invoice.supplier_county]
    .filter(Boolean)
    .join(', ');
  const adresaClient = [invoice.customer_address].filter(Boolean).join(', ');

  return (
    <div className="mx-auto max-w-[860px] overflow-hidden rounded-xl border border-border bg-white text-[#1f2430] shadow-sm">
      <div className="px-8 py-7">
        {/* ── Antet: logo la stânga, banda cu numărul la dreapta ─────────── */}
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            {logo ? (
              <img
                src={logo}
                alt={invoice.supplier_name ?? 'Logo'}
                className="max-h-[54px] max-w-[220px] object-contain"
              />
            ) : (
              <p className="text-2xl font-extrabold tracking-tight">{invoice.supplier_name}</p>
            )}
          </div>

          <div className="w-[300px] shrink-0">
            <div className="flex items-baseline justify-between bg-[#e8622a] px-4 py-2 text-white">
              <span className="text-lg font-semibold">
                {getInvoiceTypeLabel(invoice.invoice_type)}
              </span>
              <span className="font-mono text-lg font-bold">{invoice.invoice_number}</span>
            </div>
            <div className="flex items-start justify-between gap-3 px-1 pt-2 text-[11px] leading-relaxed">
              <div>
                <p>
                  <span className="font-semibold">Data emiterii:</span>{' '}
                  {format(new Date(invoice.issue_date), 'dd.MM.yyyy', { locale: ro })}
                </p>
                {invoice.due_date && (
                  <p>
                    <span className="font-semibold">Termen plata:</span>{' '}
                    {format(new Date(invoice.due_date), 'dd.MM.yyyy', { locale: ro })}
                  </p>
                )}
              </div>
              {/* Regimul se anunţă SUS, nu doar pe linie: e primul lucru la care
                  se uită un contabil când primeşte hârtia. */}
              <p className="whitespace-nowrap font-semibold">
                Cota TVA (
                {esteMarja
                  ? 'TVA Inclus'
                  : mentiuneInLocDeCifra
                    ? 'Neplatitor'
                    : `${cotaAfisata ?? 0}% - Normala`}
                )
              </p>
            </div>
          </div>
        </div>

        {/* ── Părţile ────────────────────────────────────────────────────── */}
        <div className="mt-8 grid grid-cols-1 gap-8 text-[11px] leading-relaxed md:grid-cols-2">
          <div>
            <p className="font-semibold">Furnizor:</p>
            <p className="mt-1 text-[15px] font-bold">{invoice.supplier_name}</p>
            <dl className="mt-3 space-y-0.5">
              {invoice.supplier_reg_com && (
                <Rand eticheta="Reg. com.:" valoare={invoice.supplier_reg_com} />
              )}
              {invoice.supplier_cui && <Rand eticheta="CIF:" valoare={invoice.supplier_cui} />}
              {adresaFurnizor && <Rand eticheta="Adresa:" valoare={adresaFurnizor} />}
              {conturi.length > 0
                ? conturi.map((cont) => (
                    <Rand
                      key={cont.iban}
                      eticheta={`IBAN (${cont.currency ?? 'RON'}):`}
                      valoare={cont.iban}
                      mono
                    />
                  ))
                : invoice.supplier_iban && (
                    <Rand eticheta="IBAN:" valoare={invoice.supplier_iban} mono />
                  )}
              {invoice.supplier_phone && <Rand eticheta="Tel.:" valoare={invoice.supplier_phone} />}
              {invoice.supplier_email && (
                <Rand eticheta="Email:" valoare={invoice.supplier_email} />
              )}
              {/* Obligatoriu pe documentele unui SRL — L31/1990 art. 74. */}
              {capitalSocial != null && (
                <Rand eticheta="Capital social:" valoare={String(capitalSocial)} />
              )}
            </dl>
          </div>

          <div>
            <p className="font-semibold">Client:</p>
            <p className="mt-1 text-[15px] font-bold">{invoice.customer_name}</p>
            <dl className="mt-3 space-y-0.5">
              {(invoice.customer_cui || invoice.customer_cnp) && (
                <Rand
                  eticheta="CIF/CNP:"
                  valoare={invoice.customer_cui ?? invoice.customer_cnp ?? ''}
                />
              )}
              {adresaClient && <Rand eticheta="Adresa:" valoare={adresaClient} />}
              {invoice.customer_county && (
                <Rand eticheta="Judet:" valoare={invoice.customer_county} />
              )}
              <Rand eticheta="Tara:" valoare="Romania" />
              {invoice.customer_email && (
                <Rand eticheta="Email:" valoare={invoice.customer_email} />
              )}
              {invoice.customer_phone && <Rand eticheta="Tel.:" valoare={invoice.customer_phone} />}
            </dl>
          </div>
        </div>

        {/* ── Liniile ────────────────────────────────────────────────────── */}
        <table className="mt-7 w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-[#e8622a] text-white">
              <th className="w-[36px] px-2 py-2 text-left font-semibold">Nr.</th>
              <th className="px-2 py-2 text-left font-semibold">Denumire produs/serviciu</th>
              <th className="w-[46px] px-2 py-2 text-left font-semibold">U.M.</th>
              <th className="w-[48px] px-2 py-2 text-left font-semibold">Cant.</th>
              <th className="w-[104px] px-2 py-2 text-right font-semibold leading-tight">
                Preț unitar
                <br />
                <span className="font-normal">({moneda} fara TVA)</span>
              </th>
              <th className="w-[86px] px-2 py-2 text-right font-semibold leading-tight">
                Valoare
                <br />
                <span className="font-normal">({moneda})</span>
              </th>
              <th
                className={`px-2 py-2 text-right font-semibold leading-tight ${
                  mentiuneInLocDeCifra ? 'w-[128px]' : 'w-[80px]'
                }`}
              >
                TVA
                <br />
                <span className="font-normal">({moneda})</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-2 py-6 text-center text-muted-foreground">
                  Factura nu are linii.
                </td>
              </tr>
            ) : (
              lines.map((line) => (
                <tr key={line.id} className="align-top border-b border-[#e6e8ec]">
                  <td className="px-2 py-3">{line.line_no}</td>
                  <td className="px-2 py-3">
                    <DescriereaLiniei descriere={line.description} vin={line.vin} />
                  </td>
                  <td className="px-2 py-3">{line.unit_code}</td>
                  <td className="px-2 py-3 tabular-nums">{line.quantity}</td>
                  <td className="px-2 py-3 text-right tabular-nums">{nr(line.unit_price)}</td>
                  <td className="px-2 py-3 text-right tabular-nums">{nr(line.line_total)}</td>
                  {/* În regim de marjă aici NU stă o cifră, ci menţiunea legală.
                      Un „0%" ar spune că operaţiunea e scutită — fals: taxa
                      există, e înăuntrul preţului şi se socoteşte pe marjă. */}
                  <td className="px-2 py-3 text-right">
                    {mentiuneInLocDeCifra ? (
                      <span className="text-[10px] leading-snug text-[#5b6472]">
                        {/* `?? MENTIUNE_MARJA` nu e o plasă pentru un caz
                            imposibil: menţiunea art. 312 e CERUTĂ pe document
                            (art. 312 alin. 12). Dacă un rând vechi n-a
                            apucat-o în `notes`, hârtia trebuie s-o poarte
                            oricum — altfel documentul nu spune sub ce regim s-a
                            emis. Măsurat 18 aug 2026: zero facturi la marjă în
                            bază, deci nu acoperă nimic existent. */}
                        {mentiune ?? MENTIUNE_MARJA}
                      </span>
                    ) : (
                      <span className="tabular-nums">{nr(line.vat_amount)}</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* ── Totaluri ───────────────────────────────────────────────────── */}
        <div className="mt-4 flex justify-end">
          <div className="w-[420px] text-[11px]">
            <div className="flex items-center justify-between border-b border-[#e6e8ec] py-2">
              <span>Subtotal</span>
              <span className="flex-1 pr-8 text-right tabular-nums">
                {nr(invoice.total_without_vat)}
              </span>
              <span className="w-[90px] text-right tabular-nums">{nr(invoice.vat_total)}</span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-[15px] font-bold">Total plata</span>
              <span className="text-[15px] font-bold tabular-nums">
                {nr(invoice.total_with_vat)} {moneda}
              </span>
            </div>
          </div>
        </div>

        {/* ── Subsol legal ───────────────────────────────────────────────── */}
        <div className="mt-5 space-y-0.5 text-[10.5px]">
          {invoice.anaf_index_incarcare && (
            <p>Index incarcare ANAF: {invoice.anaf_index_incarcare}</p>
          )}
          <p>
            Factura este valabila fara semnatura si stampila, conform art. 319 alin. 29 din C.F.
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 rounded-sm border border-[#e8622a] px-4 py-3 text-[10.5px] md:grid-cols-3">
          <div>
            <p className="font-semibold">Intocmit de:</p>
            <p className="mt-1">-</p>
            <p>CNP: -</p>
          </div>
          <div>
            <p className="font-semibold">Date privind expeditia:</p>
            <p className="mt-1">
              Numele delegatului: -, CI: -. -. Expediere la data de .........., ora .....
            </p>
          </div>
          <div className="md:text-right">
            <p className="font-semibold">Semnatura de primire:</p>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Descrierea unei linii: numele maşinii îngroşat, apoi specificaţiile mărunt.
 *
 * Textul vine ÎNGHEŢAT din `invoice_lines.description`, compus de
 * `descrierea_masinii_pe_factura` la emitere şi despărţit prin linii noi. Nu se
 * reciteşte din maşină la tipărire: o factură din iunie n-are voie să se
 * retipărească peste un an cu kilometrajul de azi.
 *
 * ⚠️ `vin` rămâne ca plasă pentru facturile VECHI, emise înainte de blocul de
 * specificaţii — ele au o singură linie în descriere şi seria de şasiu doar în
 * coloana ei. Se scrie doar dacă descrierea n-o conţine deja, altfel ar apărea
 * de două ori pe aceeaşi hârtie.
 */
function DescriereaLiniei({ descriere, vin }: { descriere: string; vin: string | null }) {
  const randuri = (descriere ?? '').split('\n').filter((r) => r.trim() !== '');
  const [nume, ...specificatii] = randuri;

  return (
    <>
      <p className="font-semibold">{nume ?? descriere}</p>
      {specificatii.length > 0 && (
        <div className="mt-1.5 flex flex-col gap-px text-[10px] leading-snug text-[#5b6472]">
          {specificatii.map((rand) => (
            <span key={rand}>{rand}</span>
          ))}
        </div>
      )}
      {vin && !descriere?.includes(vin) && (
        <p className="mt-1 text-[10px] text-[#5b6472]">Serie Sasiu: {vin}</p>
      )}
    </>
  );
}

/** Un rând „etichetă — valoare" din blocul unei părţi. */
function Rand({ eticheta, valoare, mono }: { eticheta: string; valoare: string; mono?: boolean }) {
  return (
    <div className="flex gap-2">
      <dt className="w-[92px] shrink-0 font-semibold">{eticheta}</dt>
      <dd className={mono ? 'font-mono' : undefined}>{valoare}</dd>
    </div>
  );
}
