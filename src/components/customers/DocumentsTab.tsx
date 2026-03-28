import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Download,
  Eye,
  FileText,
  Paperclip,
  Pencil,
  Plus,
  Upload,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ContractTypeBadge } from '@/components/contracts/ContractTypeBadge';
import { type Contract, type ContractStatus, useContracts } from '@/hooks/useContracts';
import { cn } from '@/lib/utils';

interface DocumentsTabProps {
  customerId: string;
  enabled: boolean;
}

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

interface DocumentGroup {
  key: string;
  label: string;
  isAlte: boolean;
  contracts: Contract[];
}

function groupContracts(contracts: Contract[]): DocumentGroup[] {
  const byCarId = new Map<string, Contract[]>();
  const noCarDocs: Contract[] = [];

  for (const c of contracts) {
    if (c.car_id && c.car) {
      const existing = byCarId.get(c.car_id) ?? [];
      existing.push(c);
      byCarId.set(c.car_id, existing);
    } else {
      noCarDocs.push(c);
    }
  }

  const groups: DocumentGroup[] = [];

  for (const [carId, docs] of byCarId) {
    const car = docs[0].car!;
    groups.push({
      key: carId,
      label: `${car.make} ${car.model} ${car.year}`,
      isAlte: false,
      contracts: docs,
    });
  }

  // Sort car groups by most recent document first
  groups.sort((a, b) => {
    const aDate = a.contracts[0]?.updated_at ?? '';
    const bDate = b.contracts[0]?.updated_at ?? '';
    return bDate.localeCompare(aDate);
  });

  // Always add "Alte documente" group at the end
  groups.push({
    key: '__alte__',
    label: 'Alte documente',
    isAlte: true,
    contracts: noCarDocs,
  });

  return groups;
}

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
      <div className="shrink-0 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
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
              window.open(contract.pdf_url!, '_blank');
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

function UploadZone() {
  return (
    <div className="border-2 border-dashed border-border/50 rounded-lg p-6 text-center text-muted-foreground text-sm mt-2">
      <Upload className="h-5 w-5 mx-auto mb-2 opacity-50" />
      <p>Trage fișiere aici sau click pentru upload</p>
      <p className="text-xs mt-1">PDF, DOCX, XLSX, JPG, PNG (max 25MB)</p>
    </div>
  );
}

export function DocumentsTab({ customerId, enabled }: DocumentsTabProps) {
  const navigate = useNavigate();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const { data: allContracts = [], isLoading } = useContracts({ customerId });
  const contracts = allContracts.filter((c) => c.document_type !== 'test_drive');

  const toggleGroup = (key: string) =>
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  if (!enabled) return null;

  const count = contracts.length;
  const groups = groupContracts(contracts);

  return (
    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary" />
          Documente
          {count > 0 && (
            <span className="min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-medium px-1.5">
              {count}
            </span>
          )}
        </h3>
        <Button
          variant="outline"
          size="xs"
          onClick={() => navigate(`/documente/generator?customerId=${customerId}`)}
        >
          <Plus className="h-3.5 w-3.5 mr-1" />
          Adaugă document
        </Button>
      </div>

      {/* Content */}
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
      ) : count === 0 ? (
        <div>
          <p className="text-sm text-muted-foreground py-4 text-center">
            Niciun document. Documentele legate de vânzări vor apărea automat aici.
          </p>
          <UploadZone />
        </div>
      ) : (
        <div className="space-y-3">
          {groups.map((group) => {
            // Skip empty non-alte groups
            if (!group.isAlte && group.contracts.length === 0) return null;

            const collapsed = !!collapsedGroups[group.key];

            return (
              <div key={group.key}>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.key)}
                  className="w-full flex items-center justify-between py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground transition-colors"
                >
                  <span className="flex items-center gap-1.5">
                    {group.isAlte ? (
                      <Paperclip className="h-3.5 w-3.5" />
                    ) : (
                      <FileText className="h-3.5 w-3.5" />
                    )}
                    {group.label}
                    {group.contracts.length > 0 && (
                      <span className="text-[10px] font-normal normal-case tracking-normal text-muted-foreground">
                        ({group.contracts.length})
                      </span>
                    )}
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
                    {group.contracts.length > 0 ? (
                      group.contracts.map((contract) => (
                        <DocumentEntry key={contract.id} contract={contract} />
                      ))
                    ) : group.isAlte ? (
                      <p className="text-xs text-muted-foreground px-3 py-1">
                        Niciun document fără mașină asociată.
                      </p>
                    ) : null}

                    {group.isAlte && <UploadZone />}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
