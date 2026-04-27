import { Loader2 } from 'lucide-react';
import { useCallback, useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';

import { DealFormContent } from '@/components/pipeline/DealFormContent';
import { DealFormShell } from '@/components/pipeline/DealFormShell';
import { Form } from '@/components/ui/form';
import {
  type DealFormContextValue,
  DealFormProvider,
} from '@/features/deal-form/context/DealFormContext';
import { useAuth } from '@/hooks/useAuth';
import { useDealForm } from '@/hooks/useDealForm';
import { type DealFormData, useDealById } from '@/hooks/usePipeline';
import { usePipelineMutations } from '@/hooks/usePipelineMutations';

const DealFormPage = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const defaultStage = searchParams.get('stage') || 'nou';
  const defaultCustomerId = searchParams.get('customerId') || undefined;
  const defaultCarId = searchParams.get('carId') || undefined;
  const defaultTab = searchParams.get('tab') || undefined;

  const { profile } = useAuth();
  const { deal, isLoading } = useDealById(id);
  const { addDeal, updateDeal, isAdding, isUpdating } = usePipelineMutations(
    profile?.dealership_id
  );
  const isSubmitting = isAdding || isUpdating;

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
        await updateDeal({ ...data, id: deal.id, updated_at: deal.updated_at });
        navigate(`/pipeline/oportunitati/${deal.id}`);
        return;
      }

      await addDeal(data);
      navigate('/pipeline');
    },
    [addDeal, deal, navigate, updateDeal]
  );

  const hook = useDealForm({
    deal,
    onSubmit: handleSubmit,
    onClose: () => navigate(closePath),
    defaultStage: deal?.stage || defaultStage,
    defaultCustomerId,
    defaultCarId,
    defaultTab,
    onTabChangeExternal: syncTabToUrl,
  });

  const contextValue = useMemo<DealFormContextValue>(
    () => ({
      ...hook,
      deal,
      isSubmitting,
      defaultCustomerId,
      defaultCarId,
    }),
    [hook, deal, isSubmitting, defaultCustomerId, defaultCarId]
  );

  if (id && isLoading && !deal) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <DealFormProvider value={contextValue}>
      <Form {...hook.form}>
        <DealFormShell>
          <DealFormContent />
        </DealFormShell>
      </Form>
    </DealFormProvider>
  );
};

export default DealFormPage;
