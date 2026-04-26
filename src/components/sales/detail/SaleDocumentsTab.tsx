import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { FileText, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  CONTRACT_STATUSES,
  type ContractStatus,
  type ContractType,
  getContractTypeInfo,
} from '@/hooks/useContracts';
import { EmptyTabState } from './SaleDetailFields';

export interface SaleRelatedContract {
  id: string;
  contract_number: string | null;
  document_type: ContractType;
  status: ContractStatus | null;
  signed_date: string | null;
}

interface SaleDocumentsTabProps {
  customerId?: string | null;
  carId?: string | null;
  contracts: SaleRelatedContract[];
}

export function SaleDocumentsTab({ customerId, carId, contracts }: SaleDocumentsTabProps) {
  const navigate = useNavigate();

  return (
    <div className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary" />
          Documente asociate ({contracts.length})
        </h3>
        <Button
          size="sm"
          className="h-8 text-sm"
          onClick={() => navigate(`/documente/generator?customerId=${customerId}&carId=${carId}`)}
        >
          <Plus className="h-3 w-3" />
          Document
        </Button>
      </div>
      {contracts.length === 0 ? (
        <EmptyTabState icon={FileText} message="Niciun document asociat." />
      ) : (
        <div className="space-y-2">
          {contracts.map((contract) => {
            const typeInfo = getContractTypeInfo(contract.document_type);
            const statusInfo = CONTRACT_STATUSES.find((status) => status.value === contract.status);

            return (
              <button
                type="button"
                key={contract.id}
                className="flex w-full items-center justify-between rounded-md border border-border/60 bg-muted/30 p-3 text-left transition-colors hover:bg-muted/50"
                onClick={() => navigate(`/documente/${contract.id}`)}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
                      {contract.contract_number || '—'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {typeInfo.label}
                      {contract.signed_date &&
                        ` · ${format(new Date(contract.signed_date), 'dd MMM yyyy', { locale: ro })}`}
                    </p>
                  </div>
                </div>
                <Badge variant="outline" className="shrink-0 text-xs">
                  {statusInfo?.label || contract.status || 'Draft'}
                </Badge>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
