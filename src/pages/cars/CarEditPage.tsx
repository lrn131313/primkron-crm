import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { CarFormContent } from '@/components/cars/CarFormContent';
import { CarFormShell } from '@/components/cars/CarFormShell';
import { Form } from '@/components/ui/form';
import { Skeleton } from '@/components/ui/skeleton';
import { CarFormProvider } from '@/features/car-form/context/CarFormContext';
import type { CarFormValues } from '@/features/car-form/schema';
import { useAuth } from '@/hooks/useAuth';
import { getTabWithFirstError, useCarForm } from '@/hooks/useCarForm';
import { useCarImages } from '@/hooks/useCarImages';
import { useCarMutations } from '@/hooks/useCarMutations';
import { useCarById } from '@/hooks/useCars';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';

const CarEditPage = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultTab = searchParams.get('tab') || undefined;
  const queryClient = useQueryClient();

  const { car, isLoading } = useCarById(id);
  const { updateCar, isUpdating } = useCarMutations();
  const { profile, dealershipId } = useAuth();

  // Image hook with real carId
  const imageHook = useCarImages({ carId: id || null, dealershipId: dealershipId ?? null });

  // ── Submit handler — updates car, uploads images, navigates ──
  // CARS-EP1/2/3: typed payload, no console.error, narrow catch.
  const handleSubmit = useCallback(
    async (
      data: Omit<CarFormValues, 'features' | 'total_cost'> & {
        features: string[] | null;
        documents: string[];
      }
    ): Promise<string | null> => {
      if (!id || !car) {
        toast.error('Mașina nu a fost găsită. Reîncarcă pagina.');
        return null;
      }
      try {
        await updateCar({ id, ...(data as Record<string, unknown>) });
        toast.success('Mașină actualizată cu succes!');

        // Upload pending images
        if (imageHook.pendingImages.length > 0) {
          try {
            const primaryImageUrl = await imageHook.uploadImages(id);
            if (primaryImageUrl && dealershipId) {
              const { error: dbError } = await supabase
                .from('cars')
                .update({ primary_image_url: primaryImageUrl })
                .eq('id', id)
                .eq('dealership_id', dealershipId);
              if (dbError) throw dbError;
              queryClient.invalidateQueries({ queryKey: queryKeys.cars });
            }
          } catch {
            toast.error('Mașina a fost salvată, dar imaginile nu au fost încărcate.');
          }
        }

        // Log activity
        if (profile) {
          void logActivity({
            actionType: 'update',
            entityType: 'car',
            entityId: id,
            description: `Mașină actualizată: ${data.make || ''} ${data.model || ''} (${data.year || ''})`,
          });
        }

        navigate(`/masini/${id}`);
        return id;
      } catch (error: unknown) {
        const err = error as { code?: string; message?: string };
        let errorMessage = 'Nu s-a putut actualiza mașina.';
        if (err?.code === '23505' || err?.message?.includes('duplicate key')) {
          if (err?.message?.includes('idx_cars_unique_vin') || err?.message?.includes('vin')) {
            errorMessage = 'Acest VIN există deja în inventar. Te rugăm să verifici.';
          } else if (
            err?.message?.includes('idx_cars_unique_stock') ||
            err?.message?.includes('stock_number')
          ) {
            errorMessage = 'Acest număr de stoc există deja. Te rugăm să folosești un alt număr.';
          } else {
            errorMessage = 'Această mașină există deja în inventar.';
          }
        }
        toast.error(errorMessage);
        return null;
      }
    },
    [id, car, updateCar, dealershipId, imageHook, navigate, profile, queryClient]
  );

  // ── Close + tab sync ──
  const handleClose = useCallback(() => {
    navigate(id ? `/masini/${id}` : '/masini');
  }, [navigate, id]);

  const syncTabToUrl = useCallback(
    (tab: string) => {
      if (!tab) {
        setSearchParams(
          (prev) => {
            prev.delete('tab');
            return prev;
          },
          { replace: true }
        );
      } else {
        setSearchParams(
          (prev) => {
            prev.set('tab', tab);
            return prev;
          },
          { replace: true }
        );
      }
    },
    [setSearchParams]
  );

  // ── Form hook ──
  const hook = useCarForm({
    car,
    onSubmit: handleSubmit,
    onClose: handleClose,
    defaultTab,
    isEditMode: true,
    onTabChangeExternal: syncTabToUrl,
  });

  // ── Submit with error navigation ──
  const handleFormSubmit = useCallback(() => {
    hook.form.handleSubmit(hook.handleFormSubmit, (errors) => {
      const tabWithError = getTabWithFirstError(errors);
      if (tabWithError) hook.setActiveTab(tabWithError);
    })();
  }, [hook]);

  // Stabilize imageProps ref so CarFormImagesContext memo doesn't bust
  // on every render — the inline object literal in the provider's value
  // would otherwise defeat the slice.
  const imageProps = useMemo(
    () => ({
      existingImages: imageHook.existingImages,
      pendingImages: imageHook.pendingImages,
      onAddFiles: imageHook.addPendingImages,
      onRemovePending: imageHook.removePendingImage,
      onSetPrimaryPending: imageHook.setPrimaryPending,
      onDeleteExisting: imageHook.deleteImage,
      onSetPrimaryExisting: imageHook.setPrimary,
      isUploading: imageHook.isUploading,
      isDeleting: imageHook.isDeleting,
      disabled: isUpdating,
    }),
    [
      imageHook.existingImages,
      imageHook.pendingImages,
      imageHook.addPendingImages,
      imageHook.removePendingImage,
      imageHook.setPrimaryPending,
      imageHook.deleteImage,
      imageHook.setPrimary,
      imageHook.isUploading,
      imageHook.isDeleting,
      isUpdating,
    ]
  );

  // ── Loading state ──
  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  // ── Not found state ──
  if (!car) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="text-center space-y-2">
          <p className="text-muted-foreground">Mașina nu a fost găsită.</p>
          <button
            type="button"
            onClick={() => navigate('/masini')}
            className="text-primary hover:text-primary/80 text-sm font-medium"
          >
            Înapoi la Mașini
          </button>
        </div>
      </div>
    );
  }

  return (
    <CarFormShell
      car={car}
      activeTab={hook.activeTab}
      isSubmitting={isUpdating}
      isUploading={imageHook.isUploading}
      onClose={hook.handleCloseAttempt}
      onContinue={hook.goToNextTab}
      onBack={hook.goToPrevTab}
      onSubmit={handleFormSubmit}
      showCloseConfirm={hook.showCloseConfirm}
      setShowCloseConfirm={hook.setShowCloseConfirm}
      onConfirmClose={hook.confirmClose}
    >
      <Form {...hook.form}>
        <CarFormProvider
          value={{
            form: hook.form,
            car,
            isEditMode: true,
            isSubmitting: isUpdating,
            activeTab: hook.activeTab,
            handleTabChange: hook.handleTabChange,
            visibleOtherCosts: hook.visibleOtherCosts,
            setVisibleOtherCosts: hook.setVisibleOtherCosts,
            selectedEquipment: hook.selectedEquipment,
            setSelectedEquipment: hook.setSelectedEquipment,
            customFeaturesText: hook.customFeaturesText,
            setCustomFeaturesText: hook.setCustomFeaturesText,
            selectedDocuments: hook.selectedDocuments,
            setSelectedDocuments: hook.setSelectedDocuments,
            customDocumentsText: hook.customDocumentsText,
            setCustomDocumentsText: hook.setCustomDocumentsText,
            imageProps,
          }}
        >
          <CarFormContent />
        </CarFormProvider>
      </Form>
    </CarFormShell>
  );
};

export default CarEditPage;
