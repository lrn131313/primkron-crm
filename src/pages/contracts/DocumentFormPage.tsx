import { useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Form } from '@/components/ui/form';
import { DocumentFormContent } from '@/features/document-form/components/DocumentFormContent';
import { DocumentFormShell } from '@/features/document-form/components/DocumentFormShell';
import {
  type DocumentFormContextValue,
  DocumentFormProvider,
} from '@/features/document-form/context/DocumentFormContext';
import { type ContractType, useCreateContract } from '@/hooks/useContracts';
import { useDocumentForm } from '@/hooks/useDocumentForm';
import { useServerPdfGenerate } from '@/hooks/useServerPdf';

export default function DocumentFormPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultTab = searchParams.get('tab') || undefined;
  const defaultDocumentType = (searchParams.get('type') as ContractType) || undefined;
  const defaultCustomerId = searchParams.get('customerId') || undefined;
  const defaultCarId = searchParams.get('carId') || undefined;
  const defaultSalePriceParam = searchParams.get('salePrice');
  const defaultSalePrice = defaultSalePriceParam ? Number(defaultSalePriceParam) : undefined;

  const createContract = useCreateContract();
  const pdfGenerator = useServerPdfGenerate();

  const handleSubmit = useCallback(
    async (data) => {
      try {
        const created = await createContract.mutateAsync(data);
        // Trigger server-side PDF generation in background
        const canGeneratePdf = ['cvcs', 'cvc_cadru', 'oferta', 'pvr'].includes(
          created.document_type
        );
        if (canGeneratePdf) {
          pdfGenerator.mutate({
            entityType: 'contract',
            entityId: created.id,
            documentType: created.document_type,
            silent: true,
          });
        }
        navigate(`/documente/${created.id}`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Eroare la salvare');
        throw error;
      }
    },
    [createContract, navigate, pdfGenerator]
  );

  const handleClose = useCallback(() => {
    navigate('/documente');
  }, [navigate]);

  const syncTabToUrl = useCallback(
    (tab: string) => {
      setSearchParams(
        (prev) => {
          if (tab) prev.set('tab', tab);
          else prev.delete('tab');
          return prev;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const hook = useDocumentForm({
    contract: null,
    onSubmit: handleSubmit,
    onClose: handleClose,
    defaultTab,
    defaultDocumentType,
    defaultCustomerId,
    defaultCarId,
    defaultSalePrice,
    onTabChangeExternal: syncTabToUrl,
  });

  const contextValue = useMemo<DocumentFormContextValue>(() => hook, [hook]);

  return (
    <DocumentFormProvider value={contextValue}>
      <DocumentFormShell>
        <Form {...hook.form}>
          <DocumentFormContent />
        </Form>
      </DocumentFormShell>
    </DocumentFormProvider>
  );
}
