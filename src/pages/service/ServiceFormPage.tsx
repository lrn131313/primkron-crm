import { Loader2 } from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ServiceFormDialog } from '@/components/service/ServiceFormDialog';
import type { PendingPhoto } from '@/components/service/ServicePhotoUpload';
import { useAuth } from '@/hooks/useAuth';
import { useServiceOrderById, useServiceOrders } from '@/hooks/useServiceOrders';
import { supabase } from '@/integrations/supabase/client';
import { validateFileMagicBytes } from '@/lib/fileValidation';

const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

async function uploadPendingPhotos(
  orderId: string,
  dealershipId: string,
  userId: string,
  pendingPhotos: PendingPhoto[]
) {
  let uploaded = 0;
  let failed = 0;

  try {
    for (const photo of pendingPhotos) {
      try {
        const ext = (photo.file.name.split('.').pop() || 'jpg').toLowerCase();
        if (!ALLOWED_EXTENSIONS.has(ext)) {
          failed++;
          continue;
        }

        // Validate magic bytes
        const isValidFile = await validateFileMagicBytes(photo.file);
        if (!isValidFile) {
          failed++;
          continue;
        }

        const storagePath = `${dealershipId}/${orderId}/${crypto.randomUUID()}.${ext}`;

        const { error: uploadError } = await supabase.storage
          .from('service-photos')
          .upload(storagePath, photo.file);
        if (uploadError) throw uploadError;

        const { error: dbError } = await supabase.from('service_photos').insert({
          service_order_id: orderId,
          dealership_id: dealershipId,
          uploaded_by: userId,
          photo_type: photo.photoType,
          storage_path: storagePath,
          description: photo.description.trim() || null,
          sort_order: uploaded,
        });
        if (dbError) {
          // Cleanup orphaned storage file
          await supabase.storage.from('service-photos').remove([storagePath]);
          throw dbError;
        }
        uploaded++;
      } catch (err) {
        console.error('Failed to upload photo:', err);
        failed++;
      }
    }
  } finally {
    // Always cleanup preview URLs even if loop throws
    pendingPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
  }

  return { uploaded, failed };
}

const ServiceFormPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { profile } = useAuth();
  const isEditMode = !!id;

  const { addOrder, updateOrder } = useServiceOrders({});
  const { data: existingOrder = null, isLoading } = useServiceOrderById(
    isEditMode ? id : undefined
  );

  const defaultTab = searchParams.get('tab') || undefined;
  const fixedCarId = !isEditMode ? searchParams.get('carId') || undefined : undefined;
  const backUrl = isEditMode && id ? `/service/${id}` : '/service';

  const syncTabToUrl = (tab: string) => {
    if (!tab) {
      return;
    }
    setSearchParams(
      (prev) => {
        prev.set('tab', tab);
        return prev;
      },
      { replace: true }
    );
  };

  if (isEditMode && isLoading) {
    return (
      <div className="flex justify-center p-8">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const handleFormSubmit = async (data: any) => {
    // Null check for edit mode
    if (isEditMode && !existingOrder) {
      toast.error('Comanda nu a fost găsită.');
      navigate('/service');
      return;
    }

    const { pendingPhotos = [], ...orderData } = data;
    try {
      let orderId: string | undefined;
      if (isEditMode && existingOrder) {
        await updateOrder.mutateAsync({ id: existingOrder.id, ...orderData });
        orderId = existingOrder.id;
      } else {
        const result = await addOrder.mutateAsync(orderData);
        orderId = result?.id;
      }

      // Upload pending photos after order is saved
      if (pendingPhotos.length > 0 && orderId && profile?.dealership_id && profile?.id) {
        const { uploaded, failed } = await uploadPendingPhotos(
          orderId,
          profile.dealership_id,
          profile.id,
          pendingPhotos
        );
        if (uploaded > 0) {
          toast.success(
            `${uploaded} ${uploaded === 1 ? 'fotografie încărcată' : 'fotografii încărcate'}.`
          );
        }
        if (failed > 0) {
          toast.error(
            `${failed} ${failed === 1 ? 'fotografie nu a putut fi încărcată' : 'fotografii nu au putut fi încărcate'}.`
          );
        }
      }

      navigate(orderId ? `/service/${orderId}` : '/service');
    } catch {
      // toast is shown by mutation onError — form stays open for retry
    }
  };

  return (
    <div className="space-y-4 md:space-y-6">
      <ServiceFormDialog
        open={true}
        onOpenChange={(open) => {
          if (!open) navigate(backUrl);
        }}
        order={existingOrder}
        onSubmit={handleFormSubmit}
        isSubmitting={addOrder.isPending || updateOrder.isPending}
        mode="page"
        defaultTab={defaultTab}
        fixedCarId={fixedCarId}
        onTabChangeExternal={syncTabToUrl}
      />
    </div>
  );
};

export default ServiceFormPage;
