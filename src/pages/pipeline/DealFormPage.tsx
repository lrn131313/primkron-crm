import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { DealFormDialog } from '@/components/pipeline/DealFormDialog';
import { type DealFormData, usePipeline } from '@/hooks/usePipeline';

const DealFormPage = () => {
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const defaultStage = searchParams.get('stage') || 'nou';
  const defaultCustomerId = searchParams.get('customerId') || undefined;
  const defaultCarId = searchParams.get('carId') || undefined;

  const { deals, addDeal, updateDeal } = usePipeline();
  const editingDeal = id ? deals.find((d) => d.id === id) || null : null;

  const handleSubmit = (data: DealFormData) => {
    if (editingDeal) {
      updateDeal.mutate(
        { ...data, id: editingDeal.id },
        {
          onSuccess: () => {
            toast.success('Lead actualizat cu succes!');
            navigate('/pipeline');
          },
          onError: (err) => {
            toast.error(err instanceof Error ? err.message : 'Eroare la actualizarea lead-ului');
          },
        }
      );
    } else {
      addDeal.mutate(data, {
        onSuccess: () => {
          toast.success('Lead adăugat cu succes!');
          navigate('/pipeline');
        },
        onError: (err) => {
          toast.error(err instanceof Error ? err.message : 'Eroare la adăugarea lead-ului');
        },
      });
    }
  };

  return (
    <DealFormDialog
      open={true}
      onOpenChange={(open) => {
        if (!open) navigate('/pipeline');
      }}
      deal={editingDeal}
      defaultStage={editingDeal?.stage || defaultStage}
      defaultCustomerId={defaultCustomerId}
      defaultCarId={defaultCarId}
      onSubmit={handleSubmit}
      isLoading={addDeal.isPending || updateDeal.isPending}
      mode="page"
    />
  );
};

export default DealFormPage;
