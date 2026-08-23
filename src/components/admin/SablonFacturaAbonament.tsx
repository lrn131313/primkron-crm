import { format } from 'date-fns';
import type { FacturaAbonamentCompleta } from '@/hooks/useFacturiAbonamente';
import type { AnafStatus, InvoiceType } from '@/hooks/useInvoices';
import { conturileDePeFactura } from '@/lib/invoices/conturiDePeFactura';

/**
 * Factura de abonament PRIMKRON, desenată după șablonul aprobat de owner
 * (Claude Design, „Factura PrimKron.dc.html", 11 aug 2026).
 *
 * Transcriere FIDELĂ: aceleași dimensiuni în milimetri, aceleași culori
 * (#D9531E portocaliul brandului, #17181A aproape-negru), același Poppins.
 * Singura diferență față de machetă: datele de probă sunt înlocuite cu poza
 * înghețată de pe factură. Ce firma încă n-a completat (capital, IBAN, banca)
 * se tipărește ca spațiu de completat — „________" — exact ca în machetă,
 * deși în practică garda din bază nu lasă factura să se emită fără ele.
 *
 * Componenta e foaia A4 însăși (210×297 mm) — pagina de tipărire o așază
 * pe ecran, iar la imprimare iese pe hârtie fără margini suplimentare.
 */

const PORTOCALIU = '#D9531E';
const CERNEALA = '#17181A';

/** Cifrele pe românește: virgulă la zecimale, mereu două — „395,00". */
function lei(v: number | null | undefined): string {
  return (v ?? 0).toLocaleString('ro-RO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Descrierea liniei vine din bază ca „Abonament Gold — CRM Primkron
 * (11.08.2026 – 11.09.2026)". Macheta o arată pe două rânduri: titlul gras,
 * perioada dedesubt, mărunt. Dacă formatul diferă, descrierea rămâne întreagă.
 */
function desparteDescrierea(descriere: string): { titlu: string; perioada: string | null } {
  const potrivire = descriere.match(/^(.*?)\s*\((.+)\)\s*$/s);
  if (!potrivire) return { titlu: descriere, perioada: null };
  return { titlu: potrivire[1], perioada: potrivire[2] };
}

const GOL = '________';

/**
 * Ce scrie pe factură despre plată.
 *
 * 🟥 Aici era scris FIX cuvântul „achitată", pe orice factură. Adică hârtia
 * spunea „plătit" și când nu plătise nimeni — un chitanțier pe care scrie
 * „ACHITAT" din tipografie nu poate fi crezut niciodată, fiindcă spune la fel
 * indiferent ce s-a întâmplat. Nu era o minciună de afișare: până pe 20 aug
 * 2026 nu exista în bază nicio coloană care să știe răspunsul.
 *
 * Acum îl citește: `paid_at` completat = achitată; gol = are un termen. Iar
 * termenul e chiar ziua în care i se închide ușa CRM-ului, nu o dată separată.
 *
 * Fără scadență și fără plată n-avem ce afirma — se arată ca dată lipsă, nu se
 * ghicește. Rândurile vechi rămân neatinse, dar se văd ca incomplete.
 */
export function termenulDePlata(factura: {
  paid_at: string | null;
  due_date: string | null;
  invoice_type: string;
}): string {
  /* 🟥 Pe un storno scria „Termen de plată: ________". Pe hârtia care ANULEAZĂ
     o factură nu se încasează nimic — n-are termen, n-a avut niciodată, iar
     spaţiul gol arăta ca o rubrică pe care cineva a uitat s-o completeze. La
     fel ca titlul: până azi foaia o vedea doar staff-ul Primkron; de acum o
     vede dealerul. */
  if (factura.invoice_type === 'storno') return 'Storno — nu se încasează';
  if (factura.paid_at) return 'Achitată';
  if (factura.due_date)
    return `Termen de plată: ${format(new Date(factura.due_date), 'dd.MM.yyyy')}`;
  return `Termen de plată: ${GOL}`;
}

/**
 * Ce scrie cu litere mari în capul foii.
 *
 * 🟥 Aici era scris FIX „FACTURĂ", pe orice act. Un storno — hârtia care
 * anulează o factură — are sume NEGATIVE şi trimitere la actul anulat, dar
 * ieşea din imprimantă cu acelaşi cuvânt. Adică două hârtii care spun lucruri
 * opuse arătau la fel în colţul din dreapta sus.
 *
 * Comparaţie: chitanţa şi cererea de restituire tipărite pe acelaşi antet.
 *
 * Contează de azi: până acum foaia o vedea doar staff-ul Primkron, care ştie ce
 * a apăsat. De acum o vede DEALERUL, care nu ştie.
 */
const TITLURI: Record<InvoiceType, string> = {
  standard: 'FACTURĂ',
  storno: 'FACTURĂ STORNO',
  // Un avans e, în lege, propriul lui act — nu o factură obişnuită.
  advance: 'FACTURĂ DE AVANS',
  // 🟥 O proformă NU e act fiscal. Tipărită cu „FACTURĂ" în 26pt, sub subsolul
  // de mai jos, pretinde exact statutul pe care nu-l are.
  proforma: 'PROFORMĂ',
};

export function titlulFoii(invoiceType: InvoiceType): string {
  return TITLURI[invoiceType];
}

/**
 * Ce scrie în subsol despre e-Factura.
 *
 * 🟥 Aici era o propoziţie scrisă necondiţionat: „Factură transmisă în sistemul
 * naţional RO e-Factura… disponibil în SPV". Facturile de abonament se emit cu
 * `anaf_status = 'draft'` şi nimic din drumul lor nu le trimite mai departe.
 * Măsurat 23 aug 2026: ZERO facturi de platformă cu altă stare decât `draft`.
 *
 * Comparaţie: pe colet scrie „predat curierului" din tipografie. Scrie la fel
 * şi când coletul e încă pe masă.
 *
 * Cât timp foaia o vedea doar staff-ul, minciuna nu pleca nicăieri. De când o
 * vede dealerul, el o duce la contabil — care se duce să caute în SPV un fişier
 * care nu există.
 *
 * `null` = nu scriem nimic. Tăcerea e adevărată; propoziţia nu era.
 */
export function mentiuneaEFactura(anafStatus: AnafStatus): string | null {
  if (anafStatus !== 'sent' && anafStatus !== 'accepted') return null;
  return 'Factură transmisă în sistemul național RO e-Factura. Exemplarul original este fișierul XML semnat de Ministerul Finanțelor, disponibil în SPV (OUG 120/2021, art. 4).';
}

export function SablonFacturaAbonament({ date }: { date: FacturaAbonamentCompleta }) {
  /* 🟥 `capital_social` din răspuns e al firmei de AZI. Nu se tipăreşte: pe
     hârtie merge cel îngheţat pe act, ca restul antetului. Actul emis nu se
     rescrie. */
  const { factura, linii, cod_postal } = date;
  const capitalDePeAct = factura.supplier_capital_social;

  const adresaFurnizor = [
    factura.supplier_address,
    factura.supplier_city,
    factura.supplier_county ? `jud. ${factura.supplier_county}` : null,
    cod_postal,
  ]
    .filter(Boolean)
    .join(', ');

  const adresaClient = [
    factura.customer_address,
    factura.customer_city,
    factura.customer_county ? `jud. ${factura.customer_county}` : null,
  ]
    .filter(Boolean)
    .join(', ');

  const conturi = conturileDePeFactura(
    factura.supplier_bank_accounts,
    factura.supplier_iban,
    factura.supplier_bank
  );

  /* 🟥 Aici scria `?? 21`. Pe o factură scutită de TVA (storno-ul şi proforma
     pot fi), antetul şi rândul de total ar fi scris „TVA 21%" peste sume de
     zero. Zero e un răspuns adevărat; 21 era o presupunere. */
  const cotaTva = linii.length > 0 ? Math.max(...linii.map((l) => l.vat_rate)) : 0;

  const randSubsol = [
    factura.supplier_name,
    factura.supplier_cui ? `CUI: ${factura.supplier_cui}` : null,
    factura.supplier_reg_com ? `Reg. com.: ${factura.supplier_reg_com}` : null,
    `Capital social: ${capitalDePeAct != null ? lei(capitalDePeAct) : GOL} lei`,
    adresaFurnizor || null,
    factura.supplier_email,
    factura.supplier_phone,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section
      style={{
        width: '210mm',
        minHeight: '297mm',
        fontFamily: "'Poppins', sans-serif",
        color: CERNEALA,
        background: '#fff',
        padding: '16mm 15mm 12mm',
        display: 'flex',
        flexDirection: 'column',
        boxSizing: 'border-box',
        fontSize: '9.5pt',
        lineHeight: 1.5,
        WebkitFontSmoothing: 'antialiased',
      }}
    >
      {/* ── Antet: sigla la stânga, numărul la dreapta ─────────────────────── */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '20mm',
        }}
      >
        <img
          src="/sigla-primkron-completa.webp"
          alt="PrimKron"
          style={{ width: '42mm', height: 'auto', display: 'block', marginTop: '-3mm' }}
        />
        <div
          style={{
            textAlign: 'right',
            display: 'flex',
            flexDirection: 'column',
            gap: '1.5mm',
          }}
        >
          <div
            style={{
              fontSize: '26pt',
              fontWeight: 600,
              letterSpacing: '0.06em',
              color: PORTOCALIU,
              lineHeight: 1,
            }}
          >
            {titlulFoii(factura.invoice_type)}
          </div>
          <div style={{ fontSize: '10.5pt', fontWeight: 500, letterSpacing: '0.02em' }}>
            {/* Gol la previzualizare: numărul se taie DOAR la emitere. */}
            Seria PK nr. {factura.invoice_number || GOL}
          </div>
          <div style={{ fontSize: '9pt', fontWeight: 300, color: '#5A5D62' }}>
            Data emiterii: {format(new Date(factura.issue_date), 'dd.MM.yyyy')} ·{' '}
            {termenulDePlata(factura)}
          </div>
        </div>
      </div>

      <div style={{ height: '2.2mm', background: PORTOCALIU, marginTop: '7mm' }} />

      {/* ── Părțile ────────────────────────────────────────────────────────── */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '10mm',
          marginTop: '9mm',
        }}
      >
        <div>
          <Eticheta>FURNIZOR</Eticheta>
          <div style={{ fontSize: '11pt', fontWeight: 600, marginBottom: '2mm' }}>
            {factura.supplier_name}
          </div>
          <RanduriParte>
            <div>CUI: {factura.supplier_cui ?? GOL}</div>
            <div>Reg. com.: {factura.supplier_reg_com ?? GOL}</div>
            <div>Capital social: {capitalDePeAct != null ? lei(capitalDePeAct) : GOL} lei</div>
            <div>Adresa: {adresaFurnizor || GOL}</div>
            {conturi.length > 0 ? (
              conturi.map((cont) => (
                <div key={cont.iban}>
                  {cont.eticheta} {cont.iban}
                  {cont.banca ? ` — ${cont.banca}` : ''}
                </div>
              ))
            ) : (
              <div>IBAN: ________________________</div>
            )}
            {factura.supplier_email && <div>Email: {factura.supplier_email}</div>}
            {factura.supplier_phone && <div>Telefon: {factura.supplier_phone}</div>}
          </RanduriParte>
        </div>
        <div>
          <Eticheta>CLIENT</Eticheta>
          <div style={{ fontSize: '11pt', fontWeight: 600, marginBottom: '2mm' }}>
            {factura.customer_name}
          </div>
          <RanduriParte>
            {factura.customer_cui && <div>CUI: {factura.customer_cui}</div>}
            {adresaClient && <div>Adresa: {adresaClient}</div>}
            {factura.customer_email && <div>Email: {factura.customer_email}</div>}
          </RanduriParte>
        </div>
      </div>

      {/* ── Liniile ────────────────────────────────────────────────────────── */}
      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          marginTop: '12mm',
          fontSize: '9.5pt',
        }}
      >
        <thead>
          <tr style={{ background: PORTOCALIU, color: '#fff' }}>
            <CapColoana aliniere="left" umplutura="3.2mm 4mm">
              Denumire produs / serviciu
            </CapColoana>
            <CapColoana>Cant.</CapColoana>
            <CapColoana>Preț unitar</CapColoana>
            <CapColoana>Valoare</CapColoana>
            <CapColoana umplutura="3.2mm 4mm 3.2mm 3mm">TVA ({cotaTva}%)</CapColoana>
          </tr>
        </thead>
        <tbody>
          {linii.map((linie) => {
            const { titlu, perioada } = desparteDescrierea(linie.description);
            return (
              <tr key={linie.id} style={{ borderBottom: '1px solid #E3E4E6' }}>
                <td style={{ padding: '4.5mm 4mm' }}>
                  <div style={{ fontWeight: 500 }}>{titlu}</div>
                  {perioada && (
                    <div
                      style={{
                        fontWeight: 300,
                        fontSize: '8.5pt',
                        color: '#6E7175',
                        marginTop: '0.8mm',
                      }}
                    >
                      Perioada: {perioada}
                    </div>
                  )}
                </td>
                <CelulaCifra>{linie.quantity}</CelulaCifra>
                <CelulaCifra>{lei(linie.unit_price)}</CelulaCifra>
                <CelulaCifra>{lei(linie.line_total)}</CelulaCifra>
                <CelulaCifra umplutura="4.5mm 4mm 4.5mm 3mm">{lei(linie.vat_amount)}</CelulaCifra>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* ── Totalurile ─────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '8mm' }}>
        <table
          style={{
            borderCollapse: 'collapse',
            minWidth: '78mm',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <tbody>
            <tr>
              <td style={{ padding: '1.6mm 0', fontWeight: 300, color: '#3C3F44' }}>
                Total fără TVA
              </td>
              <td style={{ padding: '1.6mm 0 1.6mm 10mm', textAlign: 'right' }}>
                {lei(factura.total_without_vat)} lei
              </td>
            </tr>
            <tr>
              <td style={{ padding: '1.6mm 0', fontWeight: 300, color: '#3C3F44' }}>
                TVA {cotaTva}%
              </td>
              <td style={{ padding: '1.6mm 0 1.6mm 10mm', textAlign: 'right' }}>
                {lei(factura.vat_total)} lei
              </td>
            </tr>
            <tr>
              <td
                style={{
                  padding: '3.4mm 0 0',
                  borderTop: `1.5px solid ${CERNEALA}`,
                  fontSize: '11pt',
                  fontWeight: 600,
                  letterSpacing: '0.02em',
                }}
              >
                TOTAL DE PLATĂ
              </td>
              <td
                style={{
                  padding: '3.4mm 0 0 10mm',
                  borderTop: `1.5px solid ${CERNEALA}`,
                  textAlign: 'right',
                  fontSize: '14pt',
                  fontWeight: 600,
                }}
              >
                {lei(factura.total_with_vat)} lei
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* ── Subsolul legal — lipit de marginea de jos a foii ───────────────── */}
      <div style={{ marginTop: 'auto', paddingTop: '12mm' }}>
        <div
          style={{
            borderTop: '1px solid #E3E4E6',
            paddingTop: '4mm',
            display: 'flex',
            flexDirection: 'column',
            gap: '1.6mm',
            fontSize: '7.5pt',
            fontWeight: 300,
            lineHeight: 1.5,
            color: '#8A8D92',
            textAlign: 'center',
          }}
        >
          <div>{randSubsol}</div>
          {mentiuneaEFactura(factura.anaf_status) && (
            <div>{mentiuneaEFactura(factura.anaf_status)}</div>
          )}
          <div>
            Emisă din CRM Primkron · valabilă fără semnătură și ștampilă (Cod fiscal, art. 319 alin.
            29)
          </div>
        </div>
      </div>
    </section>
  );
}

/** Eticheta mică, rărită, de deasupra fiecărei părți — „FURNIZOR" / „CLIENT". */
function Eticheta({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: '7.5pt',
        fontWeight: 600,
        letterSpacing: '0.18em',
        color: '#8A8D92',
        marginBottom: '3mm',
      }}
    >
      {children}
    </div>
  );
}

/** Rândurile subțiri dintr-un bloc de parte (CUI, adresă, …). */
function RanduriParte({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontWeight: 300,
        color: '#3C3F44',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.6mm',
      }}
    >
      {children}
    </div>
  );
}

/** Cap de coloană din tabelul de linii — alb pe portocaliu, majuscule rărite. */
function CapColoana({
  children,
  aliniere = 'right',
  umplutura = '3.2mm 3mm',
}: {
  children: React.ReactNode;
  aliniere?: 'left' | 'right';
  umplutura?: string;
}) {
  return (
    <th
      style={{
        textAlign: aliniere,
        fontWeight: 500,
        fontSize: '8pt',
        letterSpacing: '0.1em',
        textTransform: 'uppercase',
        padding: umplutura,
        whiteSpace: 'nowrap',
      }}
    >
      {children}
    </th>
  );
}

/** Celulă de cifre — aliniată la dreapta, cu cifre de lățime egală. */
function CelulaCifra({
  children,
  umplutura = '4.5mm 3mm',
}: {
  children: React.ReactNode;
  umplutura?: string;
}) {
  return (
    <td
      style={{
        padding: umplutura,
        textAlign: 'right',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      {children}
    </td>
  );
}
