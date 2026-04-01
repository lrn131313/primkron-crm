import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Download, Eye, FileText, Pencil, Plus, Shield } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { ContractTypeBadge } from '@/components/contracts/ContractTypeBadge';
import { type Contract, type ContractStatus, useContracts } from '@/hooks/useContracts';
import type { Car } from '@/hooks/useCars';
import { cn, safeFormatDate } from '@/lib/utils';

// --- Status styles (literal clone from Customer DocumentsTab) ---

const CONTRACT_STATUS_STYLES: Record<string, { label: string; color: string }> = {
  draft: {
    label: 'Draft',
    color: 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300',
  },
  generated: {
    label: 'Generat',
    color: 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300',
  },
  signed: {
    label: 'Semnat',
    color: 'bg-green-100 text-green-700 border-green-200 dark:bg-green-950 dark:text-green-300',
  },
  cancelled: {
    label: 'Anulat',
    color: 'bg-red-100 text-red-700 border-red-200 dark:bg-red-950 dark:text-red-300',
  },
};

function getStatusStyle(status: ContractStatus) {
  return CONTRACT_STATUS_STYLES[status] ?? CONTRACT_STATUS_STYLES.draft;
}

// --- Group contracts by customer (opposite of Customer page which groups by car) ---

interface DocumentGroup {
  key: string;
  label: string;
  contracts: Contract[];
}

function groupContractsByCustomer(contracts: Contract[]): DocumentGroup[] {
  const byCustomerId = new Map<string, Contract[]>();
  const noCustomerDocs: Contract[] = [];

  for (const c of contracts) {
    if (c.customer_id && c.customer) {
      const existing = byCustomerId.get(c.customer_id) ?? [];
      existing.push(c);
      byCustomerId.set(c.customer_id, existing);
    } else {
      noCustomerDocs.push(c);
    }
  }

  const groups: DocumentGroup[] = [];

  for (const [customerId, docs] of byCustomerId) {
    const customer = docs[0].customer;
    if (!customer) continue;
    const name =
      customer.customer_type === 'business'
        ? customer.company_name || '—'
        : `${customer.first_name || ''} ${customer.last_name || ''}`.trim() || '—';
    groups.push({ key: customerId, label: name, contracts: docs });
  }

  groups.sort((a, b) => {
    const aDate = a.contracts[0]?.updated_at ?? '';
    const bDate = b.contracts[0]?.updated_at ?? '';
    return bDate.localeCompare(aDate);
  });

  if (noCustomerDocs.length > 0) {
    groups.push({ key: '__alte__', label: 'Alte documente', contracts: noCustomerDocs });
  }

  return groups;
}

// --- Document entry (literal clone from Customer DocumentsTab) ---

function DocumentEntry({ contract }: { contract: Contract }) {
  const navigate = useNavigate();
  const status = getStatusStyle(contract.status);

  return (
    <div className="flex items-center justify-between gap-2 rounded-md px-3 py-2 hover:bg-muted/50 transition-colors group">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <FileText className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          <span className="text-sm font-medium truncate">
            {contract.contract_number || 'Fără număr'}
          </span>
          <ContractTypeBadge type={contract.document_type} />
          <Badge variant="outline" className={cn('rounded-md', status.color)}>
            {status.label}
          </Badge>
        </div>
      </div>
      <div className="shrink-0 flex items-center gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          title="Vizualizează"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/documente/${contract.id}`);
          }}
        >
          <Eye className="h-4 w-4" />
        </Button>
        {contract.pdf_url && (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            title="Descarcă PDF"
            onClick={(e) => {
              e.stopPropagation();
              window.open(contract.pdf_url ?? '', '_blank', 'noopener,noreferrer');
            }}
          >
            <Download className="h-4 w-4" />
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          title="Editează"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/documente/${contract.id}`);
          }}
        >
          <Pencil className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

// --- ITP/RCA Info Section ---

function ItpRcaSection({ car }: { car: Car }) {
  const hasWarranty = car.warranty_date || car.warranty_km;
  const hasItpRca =
    car.itp_expiry_date || car.itp_certificate_number || car.rca_expiry_date || car.rca_insurer;

  if (!hasWarranty && !hasItpRca) return null;

  return (
    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
      <h3 className="text-sm font-semibold flex items-center gap-2 mb-4">
        <Shield className="h-4 w-4 text-primary" />
        Garanție & ITP / RCA
      </h3>

      {hasWarranty && (
        <div className="space-y-1.5 mb-3">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
            Garanție Producător
          </p>
          {car.warranty_date && (
            <div className="flex items-center justify-between py-1">
              <span className="text-sm text-muted-foreground">Expirare</span>
              <span className="text-sm font-medium">
                {safeFormatDate(car.warranty_date, 'dd MMM yyyy')}
              </span>
            </div>
          )}
          {car.warranty_km && (
            <div className="flex items-center justify-between py-1">
              <span className="text-sm text-muted-foreground">Limită KM</span>
              <span className="text-sm font-medium">
                {Number(car.warranty_km).toLocaleString('ro-RO')} km
              </span>
            </div>
          )}
        </div>
      )}

      {hasWarranty && hasItpRca && <Separator className="my-3" />}

      {hasItpRca && (
        <div className="space-y-1.5">
          {(car.itp_expiry_date || car.itp_certificate_number) && (
            <>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                ITP
              </p>
              {car.itp_expiry_date && (
                <div className="flex items-center justify-between py-1">
                  <span className="text-sm text-muted-foreground">Expirare ITP</span>
                  <span className="text-sm font-medium">
                    {safeFormatDate(car.itp_expiry_date, 'dd MMM yyyy')}
                  </span>
                </div>
              )}
              {car.itp_certificate_number && (
                <div className="flex items-center justify-between py-1">
                  <span className="text-sm text-muted-foreground">Nr. Certificat</span>
                  <span className="text-sm font-medium">{car.itp_certificate_number}</span>
                </div>
              )}
            </>
          )}

          {car.itp_expiry_date && car.rca_expiry_date && <Separator className="my-2" />}

          {(car.rca_expiry_date || car.rca_insurer || car.rca_policy_number) && (
            <>
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                RCA
              </p>
              {car.rca_expiry_date && (
                <div className="flex items-center justify-between py-1">
                  <span className="text-sm text-muted-foreground">Expirare RCA</span>
                  <span className="text-sm font-medium">
                    {safeFormatDate(car.rca_expiry_date, 'dd MMM yyyy')}
                  </span>
                </div>
              )}
              {car.rca_insurer && (
                <div className="flex items-center justify-between py-1">
                  <span className="text-sm text-muted-foreground">Asigurător</span>
                  <span className="text-sm font-medium">{car.rca_insurer}</span>
                </div>
              )}
              {car.rca_policy_number && (
                <div className="flex items-center justify-between py-1">
                  <span className="text-sm text-muted-foreground">Nr. Poliță</span>
                  <span className="text-sm font-medium">{car.rca_policy_number}</span>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

// --- Main Component ---

export function CarDocumentsTab({ car }: { car: Car }) {
  const navigate = useNavigate();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const { data: allContracts = [], isLoading, isError } = useContracts({ carId: car.id });
  const contracts = allContracts.filter((c) => c.document_type !== 'test_drive');
  const groups = groupContractsByCustomer(contracts);

  const toggleGroup = (key: string) =>
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="space-y-5">
      {/* Contracts Card */}
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            Documente
          </h3>
          <Button
            variant="outline"
            size="xs"
            onClick={() => navigate(`/documente/generator?carId=${car.id}`)}
          >
            <Plus className="h-3.5 w-3.5 mr-1" />
            Adaugă document
          </Button>
        </div>

        {isLoading ? (
          <div className="space-y-3">
            {[1, 2].map((i) => (
              <div key={i} className="rounded-md border border-border/60 p-3">
                <div className="flex items-center gap-2 mb-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-4 w-20" />
                </div>
                <Skeleton className="h-4 w-48" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            A apărut o eroare la încărcarea documentelor.
          </p>
        ) : groups.length === 0 || contracts.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4 text-center">
            Niciun document. Documentele legate de vânzări vor apărea automat aici.
          </p>
        ) : (
          <div className="space-y-3">
            {groups.map((group) => {
              if (group.contracts.length === 0) return null;
              const collapsed = !!collapsedGroups[group.key];
              return (
                <div key={group.key}>
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    className="w-full flex items-center justify-between py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <span className="flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5" />
                      {group.label}
                      <span className="text-[10px] font-normal normal-case tracking-normal text-muted-foreground">
                        ({group.contracts.length})
                      </span>
                    </span>
                    <ChevronDown
                      className={cn(
                        'h-3 w-3 transition-transform duration-200',
                        collapsed && '-rotate-90'
                      )}
                    />
                  </button>
                  {!collapsed && (
                    <div className="space-y-0.5">
                      {group.contracts.map((contract) => (
                        <DocumentEntry key={contract.id} contract={contract} />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ITP/RCA Info Card */}
      <ItpRcaSection car={car} />
    </div>
  );
}
