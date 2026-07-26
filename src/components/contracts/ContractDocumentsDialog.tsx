import { FileOutput, Loader2, Printer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/hooks/useAuth';
import { type Contract, useContracts, useUpdateContract } from '@/hooks/useContracts';
import { useDealershipInfo } from '@/hooks/useDealershipSettings';
import { parseBankAccounts, primaryBankAccount } from '@/lib/bankAccounts';
import {
  type DocumentTemplate,
  generateTemplateHtml,
  type TemplateData,
} from '@/lib/documentTemplates';
import { DocumentPreviewEditor } from './DocumentPreviewEditor';
import { DocumentsSidebar } from './DocumentsSidebar';

interface ContractDocumentsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contract?: Contract | null;
}

export const ContractDocumentsDialog = ({
  open,
  onOpenChange,
  contract: initialContract,
}: ContractDocumentsDialogProps) => {
  const { profile } = useAuth();
  const { data: dealership } = useDealershipInfo();
  const { data: contracts = [] } = useContracts();
  const updateContract = useUpdateContract();
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate | null>(null);
  const [selectedContractId, setSelectedContractId] = useState<string>('');
  const [generatedHtml, setGeneratedHtml] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const selectedContract = useMemo(
    () => contracts.find((c) => c.id === selectedContractId) || null,
    [contracts, selectedContractId]
  );

  useEffect(() => {
    if (open && initialContract?.id) {
      setSelectedContractId(initialContract.id);
      setGeneratedHtml(null);
      setSelectedTemplate(null);
    }
  }, [open, initialContract?.id]);

  const getCustomerName = (contract: Contract) => {
    if (!contract.customer) return '-';
    if (contract.customer.customer_type === 'business') {
      return contract.customer.company_name || '-';
    }
    return (
      `${contract.customer.first_name || ''} ${contract.customer.last_name || ''}`.trim() || '-'
    );
  };

  const getCarLabel = (contract: Contract) => {
    if (!contract.car) return '';
    return `${contract.car.make} ${contract.car.model}`;
  };

  const handleSelectTemplate = (template: DocumentTemplate) => {
    setSelectedTemplate(template);
    setGeneratedHtml(null);
  };

  // Contul principal — [0] din `bank_accounts`. Șablonul ăsta vechi tipărește
  // „IBAN: … | Banca: …" pe un singur rând, deci un singur cont.
  const dealerPrimaryAccount = primaryBankAccount(parseBankAccounts(dealership?.bank_accounts));

  const handleGenerate = async () => {
    if (!selectedTemplate || !selectedContract) return;
    setIsGenerating(true);

    try {
      const data: TemplateData = {
        dealership: {
          company_name: dealership?.company_name || 'Dealer Auto',
          cui: dealership?.cui || '-',
          reg_commerce: dealership?.reg_commerce ?? null,
          address: dealership?.address ?? null,
          city: dealership?.city ?? null,
          county: dealership?.county ?? null,
          phone: dealership?.phone ?? null,
          email: dealership?.email || profile?.email || '',
          iban: dealerPrimaryAccount?.iban ?? null,
          bank_name: dealerPrimaryAccount?.bank_name ?? null,
        },
        customer: {
          name: getCustomerName(selectedContract),
          type: selectedContract.customer?.customer_type || 'individual',
          cnp: null,
          cui: null,
          id_series: null,
          id_number: null,
          address: '-',
          phone: selectedContract.customer?.phone || '-',
          email: selectedContract.customer?.email || '-',
        },
        car: {
          make: selectedContract.car?.make || '-',
          model: selectedContract.car?.model || '-',
          year: selectedContract.car?.year || 0,
          vin: selectedContract.car?.vin || '-',
          engine: null,
          mileage: null,
          color: null,
          fuel_type: null,
          transmission: null,
        },
        contract: {
          contract_number: selectedContract.contract_number,
          sale_price: selectedContract.sale_price || 0,
          payment_method: selectedContract.payment_method,
          signed_date: selectedContract.signed_date,
        },
        agentName: profile?.full_name || 'Reprezentant',
      };

      const snapshots = (selectedContract.contract_data as Record<string, unknown>)
        ?.document_snapshots as Record<string, string> | undefined;
      const savedHtml = snapshots?.[selectedTemplate.id];

      if (savedHtml) {
        setGeneratedHtml(savedHtml);
      } else {
        const html = generateTemplateHtml(selectedTemplate.id, data);
        setGeneratedHtml(html);
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSaveSnapshot = async (html: string) => {
    if (!selectedContract || !selectedTemplate) return;
    const existingData = (selectedContract.contract_data as Record<string, unknown>) || {};
    const existingSnapshots = (existingData.document_snapshots as Record<string, string>) || {};

    await updateContract.mutateAsync({
      id: selectedContract.id,
      contract_data: {
        ...existingData,
        document_snapshots: {
          ...existingSnapshots,
          [selectedTemplate.id]: html,
        },
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] w-[95vw] h-[90vh] p-0 flex flex-row gap-0 overflow-hidden">
        {/* Left sidebar - full height with its own header */}
        <div className="w-[280px] border-r shrink-0 flex flex-col bg-background">
          <DocumentsSidebar
            selectedTemplate={selectedTemplate?.id || null}
            onSelectTemplate={handleSelectTemplate}
          />
        </div>

        {/* Right side: top bar + preview */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top bar - only above preview */}
          <div className="flex items-center justify-between px-4 py-3 border-b shrink-0">
            <div className="flex-1 min-w-0 mr-4">
              <h2 className="text-base font-semibold truncate">
                {selectedTemplate?.name || 'Selectează un document'}
              </h2>
              <p className="text-xs text-muted-foreground truncate">
                {selectedTemplate?.description || 'Alege un tip de document din sidebar'}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Select
                value={selectedContractId}
                onValueChange={(v) => {
                  setSelectedContractId(v);
                  setGeneratedHtml(null);
                }}
              >
                <SelectTrigger className="w-[300px]">
                  <SelectValue placeholder="Selectează vânzarea..." />
                </SelectTrigger>
                <SelectContent>
                  {contracts.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.contract_number} — {getCustomerName(c)}
                      {getCarLabel(c) ? ` / ${getCarLabel(c)}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button
                onClick={handleGenerate}
                disabled={!selectedTemplate || !selectedContractId || isGenerating}
                className="bg-green-600 hover:bg-green-700 text-white"
              >
                {isGenerating ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <FileOutput className="mr-2 h-4 w-4" />
                )}
                Generează
              </Button>

              <Button
                variant="outline"
                disabled={!generatedHtml}
                onClick={() => {
                  // Trigger print from the editor
                  const printEvent = new CustomEvent('document-print');
                  window.dispatchEvent(printEvent);
                }}
              >
                <Printer className="mr-2 h-4 w-4" />
                Print / PDF
              </Button>
            </div>
          </div>

          {/* Preview area */}
          <DocumentPreviewEditor
            template={selectedTemplate}
            htmlContent={generatedHtml}
            onSaveSnapshot={handleSaveSnapshot}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
};
