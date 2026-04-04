import { supabase } from '@/integrations/supabase/client';
import { validateFileMagicBytes } from '@/lib/fileValidation';
import type { PendingPhoto } from '@/components/service/ServicePhotoUpload';

const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

export async function uploadPendingPhotos(
  orderId: string,
  dealershipId: string,
  userId: string,
  pendingPhotos: PendingPhoto[]
): Promise<{ uploaded: number; failed: number }> {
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
    pendingPhotos.forEach((p) => URL.revokeObjectURL(p.previewUrl));
  }

  return { uploaded, failed };
}
