import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

import { CarFormContent } from '@/components/cars/CarFormContent';
import { CarFormShell } from '@/components/cars/CarFormShell';
import { Form } from '@/components/ui/form';
import { CarFormProvider } from '@/features/car-form/context/CarFormContext';
import { useAuth } from '@/hooks/useAuth';
import { getTabWithFirstError, useCarForm } from '@/hooks/useCarForm';
import { useCarImages } from '@/hooks/useCarImages';
import { useCarMutations } from '@/hooks/useCarMutations';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';

const CarFormPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const defaultTab = searchParams.get('tab') || undefined;
  const queryClient = useQueryClient();

  const { addCar, isAdding } = useCarMutations();
  const { profile, dealershipId } = useAuth();

  // Image hook in pending mode (no carId yet)
  const imageHook = useCarImages({ carId: null, dealershipId: dealershipId ?? null });

  // ── Submit handler — saves car, uploads images, navigates ──
  const handleSubmit = useCallback(
    async (data: any): Promise<string | null> => {
      try {
        const newCar = await addCar(data);
        toast.success('Mașină adăugată cu succes!');

        const carId = newCar?.id ?? null;
        if (!carId) return null;

        // Upload pending images
        if (imageHook.pendingImages.length > 0) {
          try {
            const primaryImageUrl = await imageHook.uploadImages(carId);
            if (primaryImageUrl) {
              await supabase
                .from('cars')
                .update({ primary_image_url: primaryImageUrl })
                .eq('id', carId);
              queryClient.invalidateQueries({ queryKey: queryKeys.cars });
            }
          } catch (error) {
            console.error('Image upload error:', error);
            toast.error('Mașina a fost salvată, dar imaginile nu au fost încărcate.');
          }
        }

        // Log activity
        if (profile) {
          void logActivity({
            actionType: 'create',
            entityType: 'car',
            entityId: carId,
            description: `Mașină adăugată: ${data.make || ''} ${data.model || ''} (${data.year || ''})`,
          });
        }

        navigate(`/masini/${carId}`);
        return carId;
      } catch (error: any) {
        let errorMessage = 'Nu s-a putut adăuga mașina.';
        if (error?.code === '23505' || error?.message?.includes('duplicate key')) {
          if (error?.message?.includes('idx_cars_unique_vin') || error?.message?.includes('vin')) {
            errorMessage = 'Acest VIN există deja în inventar. Te rugăm să verifici.';
          } else if (
            error?.message?.includes('idx_cars_unique_stock') ||
            error?.message?.includes('stock_number')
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
    [addCar, dealershipId, imageHook, navigate, profile, queryClient]
  );

  // ── Close + tab sync ──
  const handleClose = useCallback(() => navigate('/masini'), [navigate]);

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
    car: null,
    onSubmit: handleSubmit,
    onClose: handleClose,
    defaultTab,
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
      disabled: isAdding,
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
      isAdding,
    ]
  );

  return (
    <CarFormShell
      car={null}
      activeTab={hook.activeTab}
      isSubmitting={isAdding}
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
            car: null,
            isEditMode: false,
            isSubmitting: isAdding,
            activeTab: hook.activeTab,
            handleTabChange: hook.handleTabChange,
            visibleOtherCosts: hook.visibleOtherCosts,
            setVisibleOtherCosts: hook.setVisibleOtherCosts,
            selectedEquipment: hook.selectedEquipment,
            setSelectedEquipment: hook.setSelectedEquipment,
            customFeaturesText: hook.customFeaturesText,
            setCustomFeaturesText: hook.setCustomFeaturesText,
            generateStock: hook.generateStock,
            imageProps,
          }}
        >
          <CarFormContent />
        </CarFormProvider>
      </Form>
    </CarFormShell>
  );
};

export default CarFormPage;
