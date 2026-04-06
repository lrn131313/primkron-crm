import { Eye, FileOutput, Loader2, Pencil } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { ContractTypeBadge } from '@/components/contracts/ContractTypeBadge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { type Contract, useContracts } from '@/hooks/useContracts';
import { useServerPdfGenerate, useServerPdfPreview } from '@/hooks/useServerPdf';

const PDF_SUPPORTED_TYPES = ['cvcs', 'cvc_cadru', 'oferta', 'pvr'];

interface CustomerContractsSectionProps {
  customerId: string;
  onViewContract?: (contract: Contract) => void;
}

export const CustomerContractsSection = ({
  customerId,
  onViewContract,
}: CustomerContractsSectionProps) => {
  const navigate = useNavigate();
  const { data: allContracts = [], isLoading } = useContracts({ customerId });
  const contracts = allContracts.filter((c) => c.document_type !== 'test_drive');
  const pdfGenerator = useServerPdfGenerate();
  const _pdfPreview = useServerPdfPreview();

  if (isLoading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  if (contracts.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-4">
        Niciun document pentru acest client.
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      {contracts.map((contract) => {
        const canPdf = PDF_SUPPORTED_TYPES.includes(contract.document_type);
        const hasPdf = !!contract.pdf_url;

        return (
          <div
            key={contract.id}
            className="flex items-center justify-between gap-2 rounded-md border px-3 py-2 hover:bg-muted/50 transition-colors"
          >
            {/* Info */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium truncate">{contract.contract_number}</span>
                <ContractTypeBadge type={contract.document_type} />
              </div>
              {contract.car && (
                <p className="text-xs text-muted-foreground truncate">
                  {contract.car.make} {contract.car.model} ({contract.car.year})
                </p>
              )}
            </div>

            {/* Action buttons */}
            <div className="shrink-0 flex items-center gap-0.5">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                title="Vizualizează"
                onClick={(e) => {
                  e.stopPropagation();
                  window.open(`/contracts/${contract.id}/preview`, '_blank');
                }}
              >
                <Eye className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                title="Editează"
                onClick={(e) => {
                  e.stopPropagation();
                  navigate(`/contracts/${contract.id}/edit`);
                }}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              {hasPdf ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  asChild
                  title="Descarcă PDF"
                >
                  <a
                    href={contract.pdf_url!}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <FileOutput className="h-4 w-4" />
                  </a>
                </Button>
              ) : canPdf ? (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Generează PDF"
                  disabled={pdfGenerator.isPending}
                  onClick={(e) => {
                    e.stopPropagation();
                    pdfGenerator.mutate({
                      entityType: 'contract',
                      entityId: contract.id,
                      documentType: contract.document_type,
                    });
                  }}
                >
                  {pdfGenerator.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <FileOutput className="h-4 w-4" />
                  )}
                </Button>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
};
