import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { validateFileMagicBytes } from '@/lib/fileValidation';
import { queryKeys } from '@/lib/queryKeys';

// Strip everything that isn't [a-z0-9] from the extension. car_images bucket
// allows image/jpeg, image/png, image/webp, image/gif → 3-4 char extensions
// in practice. Mirror of sanitizedExtension in useCarDocuments.ts (CARS-IMG-HIGH-2).
function sanitizedImageExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0 || dot === fileName.length - 1) return '.jpg';
  const raw = fileName.slice(dot + 1).toLowerCase();
  const safe = raw.replace(/[^a-z0-9]/g, '').slice(0, 12);
  return safe ? `.${safe}` : '.jpg';
}

export type CarImage = Database['public']['Tables']['car_images']['Row'];
export type CarImageInsert = Database['public']['Tables']['car_images']['Insert'];

export interface PendingImage {
  id: string;
  file: File;
  previewUrl: string;
  isPrimary: boolean;
  displayOrder: number;
}

interface UseCarImagesOptions {
  carId: string | null;
  dealershipId: string | null;
  /** Additional gate on top of `!!carId` (e.g. only fetch when a drawer is open). */
  enabled?: boolean;
}

export const useCarImages = ({ carId, dealershipId, enabled = true }: UseCarImagesOptions) => {
  const queryClient = useQueryClient();
  const [pendingImages, setPendingImages] = useState<PendingImage[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  // Fetch existing images for a car
  // CARS-IMG-HIGH-1: defense-in-depth tenant filter — RLS already gates this,
  // but adding the explicit dealership_id eq makes future regressions loud.
  const imagesQuery = useQuery({
    queryKey: queryKeys.carImages(carId),
    queryFn: async ({ signal }) => {
      if (!carId || !dealershipId) return [];

      const { data, error } = await supabase
        .from('car_images')
        .select('*')
        .eq('car_id', carId)
        .eq('dealership_id', dealershipId)
        .abortSignal(signal)
        .order('display_order', { ascending: true });

      if (error) throw error;
      return data as CarImage[];
    },
    enabled: !!carId && !!dealershipId && enabled,
  });

  // Add pending images (before upload)
  const existingImages = imagesQuery.data || [];
  const addPendingImages = useCallback(
    (files: File[]) => {
      setPendingImages((prev) => {
        const hasExistingPrimary = existingImages.some((img) => img.is_primary);
        const hasPendingPrimary = prev.some((img) => img.isPrimary);
        const shouldSetFirstAsPrimary = !hasExistingPrimary && !hasPendingPrimary;

        const newImages: PendingImage[] = files.map((file, index) => ({
          id: crypto.randomUUID(),
          file,
          previewUrl: URL.createObjectURL(file),
          isPrimary: shouldSetFirstAsPrimary && index === 0,
          displayOrder: prev.length + index,
        }));
        return [...prev, ...newImages];
      });
    },
    [existingImages]
  );

  // Remove pending image
  const removePendingImage = useCallback((id: string) => {
    setPendingImages((prev) => {
      const removed = prev.find((img) => img.id === id);
      if (removed) URL.revokeObjectURL(removed.previewUrl);
      const updated = prev.filter((img) => img.id !== id);
      // If we removed the primary, make the first one primary
      if (updated.length > 0 && !updated.some((img) => img.isPrimary)) {
        updated[0].isPrimary = true;
      }
      return updated;
    });
  }, []);

  // Set primary pending image
  const setPrimaryPending = useCallback((id: string) => {
    setPendingImages((prev) =>
      prev.map((img) => ({
        ...img,
        isPrimary: img.id === id,
      }))
    );
  }, []);

  // Clear all pending images' primary status (used when existing image is set as primary)
  const clearPendingPrimary = useCallback(() => {
    setPendingImages((prev) => prev.map((img) => ({ ...img, isPrimary: false })));
  }, []);

  // Upload all pending images and save to database
  const uploadImages = async (targetCarId: string): Promise<string | null> => {
    if (!dealershipId || pendingImages.length === 0) return null;

    setIsUploading(true);
    let primaryImageUrl: string | null = null;
    let failedCount = 0;

    try {
      for (const pendingImg of pendingImages) {
        // Validate magic bytes before upload
        const isValid = await validateFileMagicBytes(pendingImg.file);
        if (!isValid) {
          failedCount++;
          continue;
        }

        // CARS-IMG-HIGH-2: sanitize extension to safe lowercase chars so the
        // path doesn't carry user-controlled special characters. Original
        // file.name is not stored in car_images (only the storage path is).
        const fileExt = sanitizedImageExtension(pendingImg.file.name);
        const fileName = `${dealershipId}/${targetCarId}/${crypto.randomUUID()}${fileExt}`;

        // Upload to storage
        const { error: uploadError } = await supabase.storage
          .from('car_images')
          .upload(fileName, pendingImg.file, {
            cacheControl: '3600',
            upsert: false,
          });

        if (uploadError) {
          failedCount++;
          continue;
        }

        // Get public URL (car_images bucket is intentionally public for the
        // marketplace listings).
        const { data: urlData } = supabase.storage.from('car_images').getPublicUrl(fileName);

        const imageUrl = urlData.publicUrl;

        // Save to database
        const { error: dbError } = await supabase.from('car_images').insert({
          car_id: targetCarId,
          dealership_id: dealershipId,
          image_url: imageUrl,
          is_primary: pendingImg.isPrimary,
          display_order: pendingImg.displayOrder,
        });

        if (dbError) {
          // Best-effort orphan cleanup: the file is in the public bucket and
          // would otherwise sit there forever if the DB insert failed.
          await supabase.storage.from('car_images').remove([fileName]);
          failedCount++;
        }

        // Track primary image URL
        if (pendingImg.isPrimary) {
          primaryImageUrl = imageUrl;
        }
      }

      if (failedCount > 0) {
        toast.error(`${failedCount} din ${pendingImages.length} imagini nu s-au putut încărca.`);
      }

      // Clear pending images and revoke blob URLs
      setPendingImages((prev) => {
        prev.forEach((img) => URL.revokeObjectURL(img.previewUrl));
        return [];
      });

      // Invalidate queries
      queryClient.invalidateQueries({ queryKey: queryKeys.carImages(targetCarId) });

      return primaryImageUrl;
    } finally {
      setIsUploading(false);
    }
  };

  // Delete existing image
  // CARS-IMG-HIGH-1: storage cleanup error must be surfaced (no silent
  // orphans). CARS-IMG-LOW-1: storage path extracted defensively from URL —
  // car_images bucket has no storage_path column today; the URL split is
  // intentional and acceptable for a public bucket.
  const deleteImageMutation = useMutation({
    mutationFn: async (image: CarImage) => {
      if (!dealershipId) throw new Error('No dealership');

      // Extract file path from URL
      const urlParts = image.image_url.split('/car_images/');
      if (urlParts.length > 1) {
        const filePath = urlParts[1];
        const { error: removeError } = await supabase.storage.from('car_images').remove([filePath]);
        if (removeError) throw removeError;
      }

      const { data: deleted, error } = await supabase
        .from('car_images')
        .delete()
        .eq('id', image.id)
        .eq('dealership_id', dealershipId)
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!deleted) throw new Error('Imaginea nu a fost găsită.');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.carImages(carId) });
    },
  });

  // Set primary existing image — atomic via SECURITY DEFINER RPC.
  // CARS-IMG-CRIT-1: previous 4-step JS sequence could leave the data
  // inconsistent (zero/multiple primaries, cars.primary_image_url stale)
  // if any step failed mid-flight. The RPC tenant-gates and runs all four
  // updates in one transaction.
  const setPrimaryMutation = useMutation({
    mutationFn: async (imageId: string) => {
      if (!carId) throw new Error('No car ID');
      const { error } = await supabase.rpc('set_car_primary_image', {
        p_car_id: carId,
        p_image_id: imageId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.carImages(carId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.cars });
    },
  });

  // Clear pending images (used when dialog closes)
  const clearPendingImages = useCallback(() => {
    setPendingImages((prev) => {
      // Revoke object URLs to prevent memory leaks
      prev.forEach((img) => URL.revokeObjectURL(img.previewUrl));
      return [];
    });
  }, []);

  return {
    // Existing images from DB
    existingImages: imagesQuery.data || [],
    isLoadingImages: imagesQuery.isLoading,

    // Pending images (not yet uploaded)
    pendingImages,
    addPendingImages,
    removePendingImage,
    setPrimaryPending,
    clearPendingPrimary,
    clearPendingImages,

    // Upload
    uploadImages,
    isUploading,

    // Mutations for existing images
    deleteImage: deleteImageMutation.mutateAsync,
    setPrimary: setPrimaryMutation.mutateAsync,
    isDeleting: deleteImageMutation.isPending,
    isSettingPrimary: setPrimaryMutation.isPending,
  };
};
