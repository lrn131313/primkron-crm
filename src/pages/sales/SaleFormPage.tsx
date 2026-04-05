import { Loader2 } from 'lucide-react';
import { useCallback } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Form } from '@/components/ui/form';
import { ErrorCard } from '@/components/ui/error-card';
import { SaleFormContent } from '@/components/vanzari/SaleFormContent';
import { SaleFormShell } from '@/components/vanzari/SaleFormShell';
import { useCars } from '@/hooks/useCars';
import { useCustomers } from '@/hooks/useCustomers';
import { useAuth } from '@/hooks/useAuth';
import {
  getSaleTabWithFirstError,
  useSaleForm,
  type SaleFormTab,
  type SaleFormValues,
} from '@/hooks/useSaleForm';
import { useSaleById, useCreateSale, useUpdateSaleMutation } from '@/hooks/useSales';
import { useTeamMembers } from '@/hooks/useTeamMembers';

function emptyToNull(value?: string) {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toMutationPayload(values: SaleFormValues) {
  return {
    customer_id: values.customer_id,
    car_id: emptyToNull(values.car_id),
    agent_id: values.agent_id,
    sale_price: values.sale_price,
    discount_amount: values.discount_amount,
    status: values.status,
    payment_method: emptyToNull(values.payment_method),
    sale_type: emptyToNull(values.sale_type),
    delivery_type: emptyToNull(values.delivery_type),
    estimated_delivery_date: emptyToNull(values.estimated_delivery_date),
    actual_delivery_date: emptyToNull(values.actual_delivery_date),
    delivery_address: emptyToNull(values.delivery_address),
    delivery_notes: emptyToNull(values.delivery_notes),
    is_financially_secured: values.is_financially_secured,
    notes: emptyToNull(values.notes),
    lost_reason: emptyToNull(values.lost_reason),
    lost_reason_detail: emptyToNull(values.lost_reason_detail),
  };
}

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
  const { customers } = useCustomers();
  const { cars } = useCars({});
  const { members: teamMembers } = useTeamMembers();
  const createSale = useCreateSale();
  const updateSale = useUpdateSaleMutation();

  const hook = useSaleForm({
    sale,
    defaultTab,
    fixedCustomerId,
    fixedCarId,
  });

  const syncTabToUrl = useCallback(
    (tab: SaleFormTab) => {
      setSearchParams(
        (prev) => {
          prev.set('tab', tab);
          return prev;
        },
        { replace: true }
      );
      hook.setActiveTab(tab);
    },
    [hook, setSearchParams]
  );

  const handleClose = useCallback(() => {
    if (isEditMode && id) {
      navigate(`/vanzari/${id}`);
      return;
    }
    navigate('/vanzari');
  }, [id, isEditMode, navigate]);

  const handleSubmit = useCallback(async () => {
    await hook.form.handleSubmit(
      async (values) => {
        const payload = toMutationPayload(values);

        if (isEditMode && id) {
          const updated = await updateSale.mutateAsync({ id, ...payload });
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
  }, [createSale, hook.form, id, isEditMode, navigate, syncTabToUrl, updateSale]);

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
    <SaleFormShell
      sale={sale}
      activeTab={hook.activeTab}
      isSubmitting={createSale.isPending || updateSale.isPending}
      onClose={() => hook.handleOpenChange(false, handleClose)}
      onContinue={hook.goToNextTab}
      onBack={hook.goToPrevTab}
      onSubmit={handleSubmit}
      showCloseConfirm={hook.showCloseConfirm}
      setShowCloseConfirm={hook.setShowCloseConfirm}
      onConfirmClose={() => hook.confirmClose(handleClose)}
    >
      <Form {...hook.form}>
        <SaleFormContent
          form={hook.form}
          activeTab={hook.activeTab}
          onTabChange={syncTabToUrl}
          customers={customers}
          cars={cars}
          teamMembers={teamMembers}
          fixedCustomerId={fixedCustomerId}
          fixedCarId={fixedCarId}
          disableAgentSelect={hook.isAgent}
        />
      </Form>
    </SaleFormShell>
  );
}
