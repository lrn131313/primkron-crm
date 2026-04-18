import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { validateFileMagicBytes } from '@/lib/fileValidation';
import { queryKeys } from '@/lib/queryKeys';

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
  const imagesQuery = useQuery({
    queryKey: queryKeys.carImages(carId),
    queryFn: async ({ signal }) => {
      if (!carId) return [];

      const { data, error } = await supabase
        .from('car_images')
        .select('*')
        .eq('car_id', carId)
        .abortSignal(signal)
        .order('display_order', { ascending: true });

      if (error) throw error;
      return data as CarImage[];
    },
    enabled: !!carId && enabled,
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
          console.error('Invalid file magic bytes:', pendingImg.file.name);
          failedCount++;
          continue;
        }

        // Generate unique filename
        const fileExt = pendingImg.file.name.split('.').pop()?.toLowerCase() || 'jpg';
        const fileName = `${dealershipId}/${targetCarId}/${crypto.randomUUID()}.${fileExt}`;

        // Upload to storage
        const { error: uploadError } = await supabase.storage
          .from('car_images')
          .upload(fileName, pendingImg.file, {
            cacheControl: '3600',
            upsert: false,
          });

        if (uploadError) {
          console.error('Storage upload error:', {
            message: uploadError.message,
            name: uploadError.name,
            fileName,
            bucket: 'car_images',
            dealershipId,
            carId: targetCarId,
          });
          failedCount++;
          continue;
        }

        // Get public URL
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
          console.error('car_images table INSERT error:', {
            message: dbError.message,
            code: dbError.code,
            details: dbError.details,
            hint: dbError.hint,
            carId: targetCarId,
            dealershipId,
            imageUrl,
          });
          // Cleanup orphaned file from storage
          await supabase.storage.from('car_images').remove([fileName]);
          failedCount++;
        }

        // Track primary image URL
        if (pendingImg.isPrimary) {
          primaryImageUrl = imageUrl;
        }
      }

      if (failedCount > 0) {
        console.warn(`${failedCount} din ${pendingImages.length} imagini nu s-au putut încărca.`);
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
  const deleteImageMutation = useMutation({
    mutationFn: async (image: CarImage) => {
      // Extract file path from URL
      const urlParts = image.image_url.split('/car_images/');
      if (urlParts.length > 1) {
        const filePath = urlParts[1];
        await supabase.storage.from('car_images').remove([filePath]);
      }

      const { error } = await supabase.from('car_images').delete().eq('id', image.id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.carImages(carId) });
    },
  });

  // Set primary existing image
  const setPrimaryMutation = useMutation({
    mutationFn: async (imageId: string) => {
      if (!carId) throw new Error('No car ID');

      // First, unset all as primary
      await supabase.from('car_images').update({ is_primary: false }).eq('car_id', carId);

      // Then set the selected one as primary
      const { error } = await supabase
        .from('car_images')
        .update({ is_primary: true })
        .eq('id', imageId);

      if (error) throw error;

      // Get the image URL to update car's primary_image_url
      const { data: image } = await supabase
        .from('car_images')
        .select('image_url')
        .eq('id', imageId)
        .single();

      if (image) {
        await supabase.from('cars').update({ primary_image_url: image.image_url }).eq('id', carId);
      }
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
