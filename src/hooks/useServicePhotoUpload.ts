import type { PendingPhoto } from '@/components/service/ServicePhotoUpload';
import { supabase } from '@/integrations/supabase/client';
import { validateFileMagicBytes } from '@/lib/fileValidation';

const BUCKET = 'service-photos';
const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);

function sanitizedExt(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  const raw = dot >= 0 ? fileName.slice(dot + 1).toLowerCase() : '';
  const ext = raw.replace(/[^a-z0-9]/g, '');
  return ALLOWED_EXTENSIONS.has(ext) ? ext : 'jpg';
}

/** Uploads pending photos accumulated by the form. Each photo:
 *   1. extension allowlist check (cheap),
 *   2. magic-byte validation (defense in depth),
 *   3. storage upload to `{dealership}/{order}/{uuid}.{ext}`,
 *   4. read MAX(sort_order) for the order+photoType (append, not restart at 0),
 *   5. insert service_photos row; on insert failure cleanup the storage file.
 *
 *  Returns counts. Successful previews are revoked here; failed previews are
 *  left intact so the form can offer a retry without dead thumbnails. */
export async function uploadPendingPhotos(
  orderId: string,
  dealershipId: string,
  userId: string,
  pendingPhotos: PendingPhoto[]
): Promise<{ uploaded: number; failed: number }> {
  let uploaded = 0;
  let failed = 0;

  // Read MAX(sort_order) once per photo_type before the batch so the first
  // photo isn't always assigned 0.
  async function maxSortOrderFor(photoType: 'before' | 'after'): Promise<number> {
    const { data } = await supabase
      .from('service_photos')
      .select('sort_order')
      .eq('service_order_id', orderId)
      .eq('dealership_id', dealershipId)
      .eq('photo_type', photoType)
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();
    return data?.sort_order ?? -1;
  }
  const baseSortOrder: Record<'before' | 'after', number> = {
    before: await maxSortOrderFor('before'),
    after: await maxSortOrderFor('after'),
  };

  for (const photo of pendingPhotos) {
    const ext = sanitizedExt(photo.file.name);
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
      .from(BUCKET)
      .upload(storagePath, photo.file);
    if (uploadError) {
      failed++;
      continue;
    }

    baseSortOrder[photo.photoType] += 1;
    const { error: dbError } = await supabase.from('service_photos').insert({
      service_order_id: orderId,
      dealership_id: dealershipId,
      uploaded_by: userId,
      photo_type: photo.photoType,
      storage_path: storagePath,
      description: photo.description.trim() || null,
      sort_order: baseSortOrder[photo.photoType],
      file_name: photo.file.name,
      file_size: photo.file.size,
    });
    if (dbError) {
      await supabase.storage.from(BUCKET).remove([storagePath]);
      baseSortOrder[photo.photoType] -= 1; // give the slot back
      failed++;
      continue;
    }

    // Successful upload — release this preview URL so it doesn't leak.
    URL.revokeObjectURL(photo.previewUrl);
    uploaded++;
  }

  return { uploaded, failed };
}
