import { Loader2 } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { SaleFormContent } from '@/components/sales/SaleFormContent';
import { SaleFormShell } from '@/components/sales/SaleFormShell';
import { ErrorCard } from '@/components/ui/error-card';
import { Form } from '@/components/ui/form';
import {
  type SaleFormContextValue,
  SaleFormProvider,
} from '@/features/sale-form/context/SaleFormContext';
import { formValuesToSalePayload } from '@/features/sale-form/mappers/formValuesToSalePayload';
import { useAuth } from '@/hooks/useAuth';
import { getSaleTabWithFirstError, type SaleFormTab, useSaleForm } from '@/hooks/useSaleForm';
import { useCreateSale, useSaleById, useUpdateSaleMutation } from '@/hooks/useSales';
import { useTeamMembers } from '@/hooks/useTeamMembers';

export default function SaleFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isEditMode = !!id;
  const { role } = useAuth();
  const canCreate = role === 'owner' || role === 'saas_admin';

  const fixedCustomerId = !isEditMode ? searchParams.get('customerId') || undefined : undefined;
  const fixedCarId = !isEditMode ? searchParams.get('carId') || undefined : undefined;
  const defaultTab = searchParams.get('tab') || undefined;

  const { data: sale = null, isLoading, error } = useSaleById(isEditMode ? id : undefined);
  const { members: teamMembers } = useTeamMembers();
  const createSale = useCreateSale();
  const updateSale = useUpdateSaleMutation();

  const hook = useSaleForm({
    sale,
    defaultTab,
    fixedCustomerId,
    fixedCarId,
  });
  const {
    form,
    activeTab,
    setActiveTab,
    goToNextTab,
    goToPrevTab,
    showCloseConfirm,
    setShowCloseConfirm,
    handleOpenChange,
    confirmClose,
    isAgent,
  } = hook;

  const syncTabToUrl = useCallback(
    (tab: SaleFormTab) => {
      setSearchParams(
        (prev) => {
          prev.set('tab', tab);
          return prev;
        },
        { replace: true }
      );
      setActiveTab(tab);
    },
    [setActiveTab, setSearchParams]
  );

  const handleClose = useCallback(() => {
    if (isEditMode && id) {
      navigate(`/vanzari/${id}`);
      return;
    }
    navigate('/vanzari');
  }, [id, isEditMode, navigate]);

  const handleSubmit = useCallback(async () => {
    await form.handleSubmit(
      async (values) => {
        const payload = formValuesToSalePayload(values);

        if (isEditMode && id) {
          const updated = await updateSale.mutateAsync({ id, ...payload });
          toast.success('Vânzare actualizată.');
          navigate(updated?.id ? `/vanzari/${updated.id}` : `/vanzari/${id}`);
          return;
        }

        const created = await createSale.mutateAsync(payload);
        navigate(created?.id ? `/vanzari/${created.id}` : '/vanzari');
      },
      (errors) => {
        const tabWithError = getSaleTabWithFirstError(errors as Record<string, unknown>);
        if (tabWithError) {
          syncTabToUrl(tabWithError);
        }
      }
    )();
  }, [createSale, form, id, isEditMode, navigate, syncTabToUrl, updateSale]);

  const contextValue = useMemo<SaleFormContextValue>(
    () => ({
      form,
      sale,
      teamMembers,
      fixedCustomerId,
      fixedCarId,
      disableAgentSelect: isAgent,
      isSubmitting: createSale.isPending || updateSale.isPending,
      handleSubmit,
      activeTab,
      setActiveTab,
      handleTabChange: syncTabToUrl,
      handleContinue: goToNextTab,
      handleBack: goToPrevTab,
      showCloseConfirm,
      setShowCloseConfirm,
      handleOpenChange: (open) => handleOpenChange(open, handleClose),
      confirmClose: () => confirmClose(handleClose),
    }),
    [
      form,
      activeTab,
      setActiveTab,
      goToNextTab,
      goToPrevTab,
      showCloseConfirm,
      setShowCloseConfirm,
      handleOpenChange,
      confirmClose,
      isAgent,
      sale,
      teamMembers,
      fixedCustomerId,
      fixedCarId,
      createSale.isPending,
      updateSale.isPending,
      handleSubmit,
      syncTabToUrl,
      handleClose,
    ]
  );

  if (!isEditMode && !canCreate) {
    return (
      <ErrorCard
        message="Doar owner/admin poate crea manual o vânzare."
        onRetry={() => navigate('/vanzari')}
      />
    );
  }

  if (isEditMode && isLoading) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (isEditMode && (error || !sale)) {
    return (
      <ErrorCard message="Vânzarea nu a putut fi încărcată." onRetry={() => navigate('/vanzari')} />
    );
  }

  return (
    <SaleFormProvider value={contextValue}>
      <Form {...form}>
        <SaleFormShell>
          <SaleFormContent />
        </SaleFormShell>
      </Form>
    </SaleFormProvider>
  );
}
