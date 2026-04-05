import { Loader2 } from 'lucide-react';
import { useCallback } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { DealFormContent } from '@/components/pipeline/DealFormContent';
import { DealFormShell } from '@/components/pipeline/DealFormShell';
import { Form } from '@/components/ui/form';
import { useDealForm } from '@/hooks/useDealForm';
import { type DealFormData, usePipeline } from '@/hooks/usePipeline';

const DealFormPage = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const defaultStage = searchParams.get('stage') || 'nou';
  const defaultCustomerId = searchParams.get('customerId') || undefined;
  const defaultCarId = searchParams.get('carId') || undefined;
  const defaultTab = searchParams.get('tab') || undefined;

  const { deals, isLoading, addDeal, updateDeal } = usePipeline(id ? { showClosed: true } : {});
  const deal = id ? deals.find((item) => item.id === id) || null : null;
  const isSubmitting = addDeal.isPending || updateDeal.isPending;

  const closePath = deal?.id ? `/pipeline/oportunitati/${deal.id}` : '/pipeline';

  const syncTabToUrl = useCallback(
    (tab: string) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('tab', tab);
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const handleSubmit = useCallback(
    async (data: DealFormData) => {
      if (deal) {
        await updateDeal.mutateAsync({ ...data, id: deal.id });
        toast.success('Lead actualizat cu succes!');
        navigate(`/pipeline/oportunitati/${deal.id}`);
        return;
      }

      await addDeal.mutateAsync(data);
      toast.success('Lead adăugat cu succes!');
      navigate('/pipeline');
    },
    [addDeal, deal, navigate, updateDeal]
  );

  const {
    form,
    activeTab,
    handleTabChange,
    goToNextTab,
    goToPrevTab,
    showCloseConfirm,
    setShowCloseConfirm,
    handleCloseAttempt,
    confirmClose,
    submitForm,
    customerPopoverOpen,
    setCustomerPopoverOpen,
    carPopoverOpen,
    setCarPopoverOpen,
    customers,
    availableCars,
    teamMembers,
    notesState,
  } = useDealForm({
    deal,
    onSubmit: handleSubmit,
    onClose: () => navigate(closePath),
    defaultStage: deal?.stage || defaultStage,
    defaultCustomerId,
    defaultCarId,
    defaultTab,
    onTabChangeExternal: syncTabToUrl,
  });

  if (id && isLoading && !deal) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <Form {...form}>
      <DealFormShell
        deal={deal}
        activeTab={activeTab}
        isSubmitting={isSubmitting}
        onClose={handleCloseAttempt}
        onContinue={goToNextTab}
        onBack={goToPrevTab}
        onSubmit={submitForm}
        showCloseConfirm={showCloseConfirm}
        setShowCloseConfirm={setShowCloseConfirm}
        onConfirmClose={confirmClose}
      >
        <DealFormContent
          form={form}
          deal={deal}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          customers={customers}
          availableCars={availableCars}
          teamMembers={teamMembers}
          customerPopoverOpen={customerPopoverOpen}
          setCustomerPopoverOpen={setCustomerPopoverOpen}
          carPopoverOpen={carPopoverOpen}
          setCarPopoverOpen={setCarPopoverOpen}
          notesState={notesState}
          defaultCustomerId={defaultCustomerId}
          defaultCarId={defaultCarId}
        />
      </DealFormShell>
    </Form>
  );
};

export default DealFormPage;
