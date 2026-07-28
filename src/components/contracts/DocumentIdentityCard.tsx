import {
  Banknote,
  Calendar,
  Car,
  ChevronDown,
  ExternalLink,
  FileText,
  Link2,
  Route,
  TrendingUp,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ContractStatusBadge } from '@/components/contracts/ContractStatusBadge';
import { ContractTypeBadge } from '@/components/contracts/ContractTypeBadge';
import { AnnexParentRow } from '@/components/contracts/linking/AnnexParentRow';
import { UnlinkedAnnexesPanel } from '@/components/contracts/linking/UnlinkedAnnexesPanel';
import { type FieldDef, FieldGrid } from '@/components/customers/FieldGrid';
import { Button } from '@/components/ui/button';
import type { useContractSnapshot } from '@/hooks/useContracts';
import {
  type Contract,
  type ContractAnnexSummary,
  getContractTypeInfo,
} from '@/hooks/useContracts';
import { paymentMethodLabel } from '@/lib/paymentMethods';
import { cn, safeFormatDate } from '@/lib/utils';

interface ContractCustomerExtended {
  id: string;
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
  customer_type: string;
  email: string;
  phone: string;
  cnp?: string | null;
  cui?: string | null;
  representative_first_name?: string | null;
  representative_last_name?: string | null;
  representative_id_series?: string | null;
  representative_id_number?: string | null;
  representative_cnp?: string | null;
}

interface ContractCarExtended {
  id: string;
  make: string;
  model: string;
  year: number;
  vin: string;
  stock_number: string;
  mileage?: number | null;
  fuel_type?: string | null;
  engine?: string | null;
  transmission?: string | null;
  color_exterior?: string | null;
}

type RelatedSale = {
  id: string;
  status: string;
  sale_price: number;
  created_at: string;
  car: unknown;
};

type RelatedSaleCarInfo = { make?: string; model?: string; year?: number } | null;

interface DocumentIdentityCardProps {
  contract: Contract;
  snapshot: ReturnType<typeof useContractSnapshot>['data'];
  filteredRelated: Contract[];
  relatedSales: RelatedSale[];
  /** Task 17 — children linked via parent_contract_id (cvc_cadru parents). */
  annexes: ContractAnnexSummary[];
  /** Task 17 — the cvc_cadru parent when THIS contract is an annex. */
  parentContract: ContractAnnexSummary | null;
  daysSinceCreation: number;
  showFinancial: boolean;
  detailsExpanded: boolean;
  onToggleDetails: () => void;
  onShowSnapshot: () => void;
  formatCurrency: (value: number | null | undefined, currency?: string) => string;
}

export function DocumentIdentityCard({
  contract,
  snapshot,
  filteredRelated,
  relatedSales,
  annexes,
  parentContract,
  daysSinceCreation,
  showFinancial,
  detailsExpanded,
  onToggleDetails,
  onShowSnapshot,
  formatCurrency,
}: DocumentIdentityCardProps) {
  const typeInfo = getContractTypeInfo(contract.document_type);
  const customer = contract.customer as ContractCustomerExtended | undefined;
  const car = contract.car as ContractCarExtended | undefined;

  const customerName = customer
    ? customer.customer_type === 'business'
      ? customer.company_name || '—'
      : `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '—'
    : '—';

  const carLabel = car ? `${car.make} ${car.model} (${car.year})` : null;

  // ── DOCUMENT section fields ──
  const documentFields: FieldDef[] = [
    {
      label: 'Nr. Document',
      value: contract.document_number || contract.contract_number,
      copyable: true,
    },
    { label: 'Tip', value: typeInfo.label },
    {
      label: 'Status',
      value: getStatusLabel(contract.status),
    },
    {
      label: 'Data Creare',
      value: safeFormatDate(contract.created_at, 'dd MMM yyyy, HH:mm'),
    },
    {
      label: 'Data Semnare',
      value: contract.signed_date ? safeFormatDate(contract.signed_date, 'dd MMM yyyy') : null,
    },
    { label: 'Agent', value: contract.creator?.full_name },
    { label: 'Zile de la creare', value: String(daysSinceCreation) },
    // Task 17 — annex → parent link line (INV-48: external-tab link).
    ...(parentContract
      ? [
          {
            label: 'Anexă la contractul',
            value: parentContract.contract_number,
            href: `/documente/${parentContract.id}`,
            hrefTarget: '_blank' as const,
          },
        ]
      : []),
  ];

  // ── CLIENT section fields ──
  const clientFields: FieldDef[] = customer
    ? [
        {
          label: 'Nume',
          value: customerName,
          href: `/clienti/${contract.customer_id}`,
          hrefTarget: '_blank',
        },
        { label: 'Telefon', value: customer.phone, copyable: true, linkType: 'phone' },
        { label: 'Email', value: customer.email, copyable: true, linkType: 'email' },
        ...(customer.customer_type === 'business' && customer.company_name
          ? [{ label: 'Firmă', value: customer.company_name }]
          : []),
        {
          label: customer.customer_type === 'business' ? 'CUI' : 'CNP',
          value: customer.customer_type === 'business' ? customer.cui : customer.cnp,
          copyable: true,
        },
        ...(customer.customer_type === 'business' &&
        (customer.representative_id_series || customer.representative_id_number)
          ? [
              {
                label: 'CI Reprezentant',
                value: `seria ${customer.representative_id_series || '—'} nr. ${customer.representative_id_number || '—'}`,
              },
            ]
          : []),
        ...(customer.customer_type === 'business' &&
        (customer.representative_first_name || customer.representative_last_name)
          ? [
              {
                label: 'Reprezentant',
                value:
                  `${customer.representative_first_name || ''} ${customer.representative_last_name || ''}`.trim(),
              },
            ]
          : []),
        ...(customer.customer_type === 'business' && customer.representative_cnp
          ? [{ label: 'CNP Reprezentant', value: customer.representative_cnp, copyable: true }]
          : []),
      ]
    : [];

  // ── VEHICUL section fields ──
  const carFields: FieldDef[] = car
    ? [
        {
          label: 'Model',
          value: carLabel,
          href: `/masini/${contract.car_id}`,
          hrefTarget: '_blank',
        },
        { label: 'VIN', value: car.vin, copyable: true },
        { label: 'Nr. Stoc', value: car.stock_number, copyable: true },
        {
          label: 'Km',
          value: car.mileage != null ? `${Number(car.mileage).toLocaleString('ro-RO')} km` : null,
        },
        { label: 'Combustibil', value: car.fuel_type },
        { label: 'Motor', value: car.engine },
        { label: 'Transmisie', value: car.transmission },
        { label: 'Culoare', value: car.color_exterior },
      ]
    : [];

  // ── FINANCIAR section fields ──
  // Discount source of truth = the `discount` column (what the document chip
  // prints). The legacy `contract_data.discount` blob is the fallback so rows
  // written before the 2026-07-25 fix still display their value here.
  const discountValue =
    contract.discount ??
    (typeof contract.contract_data?.discount === 'number' ? contract.contract_data.discount : null);

  const financialFields: FieldDef[] = showFinancial
    ? [
        { label: 'Preț Vânzare', value: formatCurrency(contract.sale_price) },
        ...((contract.down_payment ?? 0) > 0
          ? [{ label: 'Avans', value: formatCurrency(contract.down_payment) }]
          : []),
        ...(contract.sale_price > 0 && (contract.down_payment ?? 0) > 0
          ? [
              {
                label: 'Rest de Plată',
                value: formatCurrency(contract.sale_price - (contract.down_payment ?? 0)),
              },
            ]
          : []),
        ...(contract.payment_method
          ? [
              {
                label: 'Metodă Plată',
                value: paymentMethodLabel(contract.payment_method),
              },
            ]
          : []),
        // Column since 2026-07-25 (what the document chip prints); legacy blob
        // kept as fallback so pre-fix rows still show their discount here.
        ...(discountValue ? [{ label: 'Discount', value: formatCurrency(discountValue) }] : []),
      ]
    : [];

  // ── TEST DRIVE section fields ──
  const testDriveFields: FieldDef[] =
    contract.document_type === 'test_drive'
      ? [
          ...(contract.test_drive_date
            ? [
                {
                  label: 'Data și Ora',
                  value: safeFormatDate(contract.test_drive_date, 'dd MMM yyyy, HH:mm'),
                },
              ]
            : []),
          ...(contract.test_drive_duration
            ? [{ label: 'Durată', value: `${contract.test_drive_duration} min` }]
            : []),
          ...(contract.test_drive_route
            ? [{ label: 'Traseu', value: contract.test_drive_route }]
            : []),
          ...(contract.test_drive_km_start
            ? [
                {
                  label: 'Km Plecare',
                  value: `${Number(contract.test_drive_km_start).toLocaleString('ro-RO')} km`,
                },
              ]
            : []),
          ...((contract as Contract & { test_drive_km_end?: number | null }).test_drive_km_end !=
          null
            ? [
                {
                  label: 'Km Sosire',
                  value: `${Number((contract as Contract & { test_drive_km_end?: number | null }).test_drive_km_end ?? 0).toLocaleString('ro-RO')} km`,
                },
              ]
            : []),
        ]
      : [];

  const showSnapshotRow = contract.status === 'signed' && !!snapshot;
  const totalRelations = filteredRelated.length + relatedSales.length;

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary" />
          Detalii Document
        </h3>
        <button
          type="button"
          onClick={onToggleDetails}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          {detailsExpanded ? 'Ascunde' : 'Arată'}
          <ChevronDown
            className={cn(
              'h-3 w-3 transition-transform duration-200',
              detailsExpanded && 'rotate-180'
            )}
          />
        </button>
      </div>

      <div
        className="grid overflow-hidden transition-[grid-template-rows] duration-300 ease-in-out"
        style={{ gridTemplateRows: detailsExpanded ? '1fr' : '0fr' }}
      >
        <div className="min-h-0 overflow-hidden">
          {/* DOCUMENT */}
          <FieldGrid
            title="Document"
            icon={FileText}
            collapsible
            bare
            defaultExpanded
            storageKey={`crm:doc_section_doc:${contract.id}`}
            fields={documentFields}
          />

          {/* CLIENT */}
          {customer && (
            <FieldGrid
              title="Client"
              collapsible
              bare
              defaultExpanded
              storageKey={`crm:doc_section_client:${contract.id}`}
              fields={clientFields}
            />
          )}

          {/* VEHICUL */}
          {car && (
            <FieldGrid
              title="Vehicul"
              icon={Car}
              collapsible
              bare
              defaultExpanded
              storageKey={`crm:doc_section_car:${contract.id}`}
              fields={carFields}
            />
          )}

          {/* FINANCIAR */}
          {showFinancial && financialFields.length > 0 && (
            <FieldGrid
              title="Financiar"
              icon={Banknote}
              collapsible
              bare
              defaultExpanded
              storageKey={`crm:doc_section_fin:${contract.id}`}
              fields={financialFields}
            />
          )}

          {/* TEST DRIVE */}
          {testDriveFields.length > 0 && (
            <FieldGrid
              title="Test Drive"
              icon={Route}
              collapsible
              bare
              defaultExpanded
              storageKey={`crm:doc_section_td:${contract.id}`}
              fields={testDriveFields}
            />
          )}

          {/* OBSERVAȚII */}
          {contract.notes && (
            <div className="py-5 px-3.5 last:pb-0 border-b border-border last:border-b-0">
              <div className="flex items-center gap-1.5 py-1">
                <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">
                  Observații
                </span>
              </div>
              <p className="text-sm whitespace-pre-line break-words mt-2 px-2">{contract.notes}</p>
            </div>
          )}

          {/* SNAPSHOT — datele clientului la momentul semnării */}
          {showSnapshotRow && (
            <div className="py-5 px-3.5 last:pb-0 border-b border-border last:border-b-0">
              <div className="flex items-center gap-1.5 py-1">
                <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">
                  Date la Semnare
                </span>
              </div>
              <div className="mt-2 px-2 flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">
                  Snapshot al datelor clientului salvate la momentul semnării.
                </p>
                <Button
                  variant="link"
                  size="sm"
                  className="h-auto p-0 text-xs shrink-0"
                  onClick={onShowSnapshot}
                >
                  Vezi datele
                </Button>
              </div>
            </div>
          )}

          {/* LEGĂTURA, DE PE ANEXĂ — pune / schimbă / desface. Se ascunde
              singură pe documentele care nu sunt anexe. Fără ea, legarea ar fi
              rămas o decizie luată o singură dată, în milisecunda creării. */}
          <AnnexParentRow contract={contract} />

          {/* ANEXE — copii legați prin parent_contract_id (Task 17) */}
          {annexes.length > 0 && (
            <div className="py-5 px-3.5 last:pb-0 border-b border-border last:border-b-0">
              <div className="flex items-center gap-1.5 py-1">
                <Link2 className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">
                  Anexe ({annexes.length})
                </span>
              </div>
              <div className="mt-2 space-y-1.5 px-2">
                {annexes.map((annex) => (
                  <Link
                    key={annex.id}
                    to={`/documente/${annex.id}`}
                    className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2 hover:bg-muted/50 transition-colors group"
                  >
                    <div className="flex items-center gap-2 flex-wrap min-w-0 flex-1">
                      <span className="text-sm font-medium font-mono">{annex.contract_number}</span>
                      <ContractTypeBadge type={annex.document_type} />
                      <ContractStatusBadge status={annex.status} />
                    </div>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60 group-hover:text-foreground transition-colors" />
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* ANEXE FĂRĂ CONTRACT — documentele clientului care ar putea
              aparține acestui contract. Se calculează la fiecare deschidere,
              nu la creare: un contract cadru poate apărea și fără om la ecran
              (aplicația îl face singură la câștigarea unei vânzări), iar
              atunci un „moment al legării" ar fi fost ratat definitiv.
              Componenta se ascunde singură când nu e nimic de propus. */}
          <UnlinkedAnnexesPanel contract={contract} />

          {/* RELAȚII — documente + vânzări legate */}
          {totalRelations > 0 && (
            <div className="py-5 px-3.5 last:pb-0 border-b border-border last:border-b-0">
              <div className="flex items-center gap-1.5 py-1">
                <Link2 className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="text-xs font-bold uppercase tracking-wide text-foreground/80">
                  Relații ({totalRelations})
                </span>
              </div>

              <div className="mt-2 grid gap-3 md:grid-cols-2 px-2">
                {filteredRelated.length > 0 && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1.5">
                      Documente Relaționate ({filteredRelated.length})
                    </p>
                    <div className="space-y-1.5">
                      {filteredRelated.map((doc) => (
                        <Link
                          key={doc.id}
                          to={`/documente/${doc.id}`}
                          className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2 hover:bg-muted/50 transition-colors group"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-medium font-mono">
                                {doc.contract_number}
                              </span>
                              <ContractTypeBadge type={doc.document_type} />
                              <ContractStatusBadge status={doc.status} />
                            </div>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              {safeFormatDate(doc.created_at, 'dd MMM yyyy')}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {doc.sale_price > 0 && (
                              <span className="text-sm font-medium">
                                {formatCurrency(doc.sale_price)}
                              </span>
                            )}
                            <ExternalLink className="h-3.5 w-3.5 text-muted-foreground/60 group-hover:text-foreground transition-colors" />
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {relatedSales.length > 0 && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1.5 flex items-center gap-1">
                      <TrendingUp className="h-3 w-3" />
                      Vânzări Client ({relatedSales.length})
                    </p>
                    <div className="space-y-1.5">
                      {relatedSales.map((sale) => {
                        const saleCar = sale.car as RelatedSaleCarInfo;
                        return (
                          <Link
                            key={sale.id}
                            to={`/vanzari/${sale.id}`}
                            className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2 hover:bg-muted/50 transition-colors group"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                {saleCar && (
                                  <span className="text-sm font-medium">
                                    {saleCar.make} {saleCar.model} ({saleCar.year})
                                  </span>
                                )}
                                <span className="text-xs text-muted-foreground capitalize">
                                  {sale.status}
                                </span>
                              </div>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {safeFormatDate(sale.created_at, 'dd MMM yyyy')}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-sm font-medium">
                                {formatCurrency(sale.sale_price || 0)}
                              </span>
                              <ExternalLink className="h-3.5 w-3.5 text-muted-foreground/60 group-hover:text-foreground transition-colors" />
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function getStatusLabel(status: string): string {
  const STATUS_LABELS: Record<string, string> = {
    draft: 'Ciornă',
    generated: 'Generat',
    trimis: 'Trimis',
    signed: 'Semnat',
    cancelled: 'Anulat',
    reziliat: 'Reziliat',
    ready: 'Pregătit',
    executed: 'Executat',
    superseded: 'Înlocuit',
  };
  return STATUS_LABELS[status] || status;
}
