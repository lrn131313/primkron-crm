import { useCallback, useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { Skeleton } from '@/components/ui/skeleton';
import { DocumentFormContent } from '@/features/document-form/components/DocumentFormContent';
import { DocumentFormShell } from '@/features/document-form/components/DocumentFormShell';
import {
  type DocumentFormContextValue,
  DocumentFormProvider,
} from '@/features/document-form/context/DocumentFormContext';
import {
  documentDataEditBlockedReason,
  isDocumentDataEditable,
  useContract,
  useUpdateContract,
} from '@/hooks/useContracts';
import { useDocumentForm } from '@/hooks/useDocumentForm';

export default function DocumentEditPage() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultTab = searchParams.get('tab') || undefined;

  const { data: contract, isLoading } = useContract(id || '');
  const updateContract = useUpdateContract();

  const handleSubmit = useCallback(
    async (data) => {
      if (!id) return;
      // Fără `try/catch`: `useUpdateContract` anunţă singur prin `onError`. Un
      // al doilea anunţ aici l-ar acoperi cu un text fix. Eroarea trece mai
      // departe neatinsă, ca formularul să rămână deschis.
      await updateContract.mutateAsync({ id, ...data });
      navigate(`/documente/${id}`);
    },
    [id, updateContract, navigate]
  );

  const handleClose = useCallback(() => {
    navigate(id ? `/documente/${id}` : '/documente');
  }, [navigate, id]);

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
    contract: contract ?? null,
    onSubmit: handleSubmit,
    onClose: handleClose,
    defaultTab,
    isEditMode: true,
    onTabChangeExternal: syncTabToUrl,
  });

  const contextValue = useMemo<DocumentFormContextValue>(() => hook, [hook]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!contract) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="text-center space-y-2">
          <p className="text-muted-foreground">Documentul nu a fost găsit.</p>
          <button
            type="button"
            onClick={() => navigate('/documente')}
            className="text-primary hover:text-primary/80 text-sm font-medium"
          >
            Înapoi la Documente
          </button>
        </div>
      </div>
    );
  }

  // Uşa, nu fereastra. Butoanele „Editează" din listă şi din antet sunt acum
  // dezactivate pe non-ciornă, dar URL-ul rămâne tastabil şi trăieşte în istoric
  // şi în bookmark-uri. Pe un document ne-ciornă textul e deja îngheţat:
  // formularul i-ar schimba coloanele fără să atingă hârtia primită de client.
  if (!isDocumentDataEditable(contract.status)) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="max-w-md space-y-3 text-center">
          <p className="font-medium">Documentul nu mai poate fi editat din formular.</p>
          <p className="text-sm text-muted-foreground">
            {documentDataEditBlockedReason(contract.status)}
          </p>
          <Button size="sm" onClick={() => navigate(`/documente/${contract.id}`)}>
            Deschide documentul
          </Button>
        </div>
      </div>
    );
  }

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
