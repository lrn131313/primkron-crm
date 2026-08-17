import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import { validateFileMagicBytes } from '@/lib/fileValidation';
import { useAuth } from './useAuth';

export interface ServicePhoto {
  id: string;
  service_order_id: string;
  dealership_id: string;
  uploaded_by: string;
  photo_type: 'before' | 'after';
  storage_path: string;
  description: string | null;
  sort_order: number;
  created_at: string;
  file_name: string | null;
  file_size: number | null;
  // Computed client-side
  url?: string;
}

const BUCKET = 'service-photos';
const SIGNED_URL_TTL_SECONDS = 60 * 60; // 1 h
const ALLOWED_PHOTO_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp']);

function sanitizedPhotoExt(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  const raw = dot >= 0 ? fileName.slice(dot + 1).toLowerCase() : '';
  const ext = raw.replace(/[^a-z0-9]/g, '');
  return ALLOWED_PHOTO_EXTS.has(ext) ? ext : 'jpg';
}

/** Resolves signed URLs for a batch of storage_paths and caches them per
 *  unique-path-set for 50 minutes (URL TTL is 60 min). Remounting the photos
 *  tab or scrolling the list re-uses the cache instead of re-hitting Storage. */
function useServicePhotoSignedUrls(paths: string[]) {
  // Stable key independent of order so re-mounts hit the cache.
  const sortedKey = paths.slice().sort().join('|');
  return useQuery({
    queryKey: ['service-photo-signed-urls', sortedKey],
    enabled: paths.length > 0,
    staleTime: 50 * 60 * 1000,
    gcTime: 50 * 60 * 1000,
    queryFn: async () => {
      if (paths.length === 0) return new Map<string, string>();
      const { data, error } = await supabase.storage
        .from(BUCKET)
        .createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);
      if (error) throw error;
      const map = new Map<string, string>();
      data?.forEach((s) => {
        if (s.signedUrl) map.set(s.path, s.signedUrl);
      });
      return map;
    },
  });
}

export function useServicePhotos(serviceOrderId: string | null) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;

  const { data: rawRows = [], isLoading: isLoadingRows } = useQuery({
    queryKey: ['service-photos', serviceOrderId, dealershipId],
    enabled: !!serviceOrderId && !!dealershipId,
    queryFn: async () => {
      if (!serviceOrderId || !dealershipId) return [];
      const { data, error } = await supabase
        .from('service_photos')
        .select('*')
        .eq('service_order_id', serviceOrderId)
        .eq('dealership_id', dealershipId)
        .order('photo_type', { ascending: true })
        .order('sort_order', { ascending: true });
      if (error) throw error;
      return (data || []) as ServicePhoto[];
    },
  });

  const paths = rawRows.map((p) => p.storage_path);
  const { data: urlMap = new Map<string, string>(), isLoading: isLoadingUrls } =
    useServicePhotoSignedUrls(paths);

  const photos = rawRows.map((photo) => ({
    ...photo,
    url: urlMap.get(photo.storage_path),
  }));

  const isLoading = isLoadingRows || (rawRows.length > 0 && isLoadingUrls);

  const uploadPhoto = useMutation({
    mutationFn: async ({
      file,
      photoType,
      description,
    }: {
      file: File;
      photoType: 'before' | 'after';
      description?: string;
    }) => {
      if (!dealershipId || !profile?.id || !serviceOrderId) throw new Error('Date invalide');

      // Defense in depth on file content — bucket also enforces mime allowlist.
      const isValid = await validateFileMagicBytes(file);
      if (!isValid) {
        throw new Error('Fișier invalid — conținutul nu corespunde tipului declarat.');
      }

      const ext = sanitizedPhotoExt(file.name);
      const storagePath = `${dealershipId}/${serviceOrderId}/${crypto.randomUUID()}.${ext}`;

      const { error: uploadError } = await supabase.storage.from(BUCKET).upload(storagePath, file);
      if (uploadError) throw uploadError;

      // Append after the current MAX(sort_order). `.maybeSingle()` returns
      // null on empty parents instead of raising PGRST116.
      const { data: maxData } = await supabase
        .from('service_photos')
        .select('sort_order')
        .eq('service_order_id', serviceOrderId)
        .eq('dealership_id', dealershipId)
        .eq('photo_type', photoType)
        .order('sort_order', { ascending: false })
        .limit(1)
        .maybeSingle();
      const nextSortOrder = (maxData?.sort_order ?? -1) + 1;

      const { data, error } = await supabase
        .from('service_photos')
        .insert({
          service_order_id: serviceOrderId,
          dealership_id: dealershipId,
          uploaded_by: profile.id,
          photo_type: photoType,
          storage_path: storagePath,
          description: description || null,
          sort_order: nextSortOrder,
          file_name: file.name,
          file_size: file.size,
        })
        .select('*')
        .single();
      if (error) {
        // Orphan cleanup — best effort, surface storage error if it bubbles.
        const { error: removeError } = await supabase.storage.from(BUCKET).remove([storagePath]);
        if (removeError && !error.message) throw removeError;
        throw error;
      }
      return data as ServicePhoto;
    },
    onMutate: async ({ file, photoType, description }) => {
      await queryClient.cancelQueries({
        queryKey: ['service-photos', serviceOrderId, dealershipId],
      });
      const previous = queryClient.getQueryData<ServicePhoto[]>([
        'service-photos',
        serviceOrderId,
        dealershipId,
      ]);
      const objectUrl = URL.createObjectURL(file);
      queryClient.setQueryData<ServicePhoto[]>(
        ['service-photos', serviceOrderId, dealershipId],
        (old = []) => [
          ...old,
          {
            id: `optimistic-${crypto.randomUUID()}`,
            service_order_id: serviceOrderId!,
            dealership_id: dealershipId || '',
            uploaded_by: profile?.id || '',
            photo_type: photoType,
            storage_path: '',
            description: description || null,
            sort_order: old.filter((p) => p.photo_type === photoType).length,
            created_at: new Date().toISOString(),
            file_name: file.name,
            file_size: file.size,
            url: objectUrl,
          },
        ]
      );
      return { previous, objectUrl };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          ['service-photos', serviceOrderId, dealershipId],
          context.previous
        );
      }
      if (context?.objectUrl) URL.revokeObjectURL(context.objectUrl);
      aratEroarea(err, 'Eroare la încărcarea fotografiei.');
    },
    onSettled: (_data, _err, _vars, context) => {
      if (context?.objectUrl) URL.revokeObjectURL(context.objectUrl);
      queryClient.invalidateQueries({
        queryKey: ['service-photos', serviceOrderId, dealershipId],
      });
    },
    onSuccess: () => {
      toast.success('Foto adăugată');
    },
  });

  const updatePhoto = useMutation({
    mutationFn: async ({
      photoId,
      description,
      sort_order,
    }: {
      photoId: string;
      description?: string;
      sort_order?: number;
    }) => {
      if (!dealershipId) throw new Error('Dealership invalid');
      const updates: { description?: string; sort_order?: number } = {};
      if (description !== undefined) updates.description = description;
      if (sort_order !== undefined) updates.sort_order = sort_order;

      const { data, error } = await supabase
        .from('service_photos')
        .update(updates)
        .eq('id', photoId)
        .eq('dealership_id', dealershipId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error('Fotografia nu a fost găsită');
    },
    onMutate: async ({ photoId, description, sort_order }) => {
      await queryClient.cancelQueries({
        queryKey: ['service-photos', serviceOrderId, dealershipId],
      });
      const previous = queryClient.getQueryData<ServicePhoto[]>([
        'service-photos',
        serviceOrderId,
        dealershipId,
      ]);
      queryClient.setQueryData<ServicePhoto[]>(
        ['service-photos', serviceOrderId, dealershipId],
        (old = []) =>
          old.map((p) => {
            if (p.id !== photoId) return p;
            return {
              ...p,
              ...(description !== undefined && { description }),
              ...(sort_order !== undefined && { sort_order }),
            };
          })
      );
      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          ['service-photos', serviceOrderId, dealershipId],
          context.previous
        );
      }
      aratEroarea(err, 'Nu s-a putut actualiza fotografia.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: ['service-photos', serviceOrderId, dealershipId],
      });
    },
    onSuccess: () => {
      toast.success('Foto actualizată');
    },
  });

  // Delete order: DB row first (authoritative), then storage. If DB delete
  // fails (RLS denial, gone), we never touch storage. If storage fails after
  // DB succeeds, surface the error so the user retries — the file ends up
  // orphan only if BOTH steps were aborted client-side.
  const deletePhoto = useMutation({
    mutationFn: async (photoId: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');
      // Optimistic entries have IDs like 'optimistic-xxx' — skip DB, just drop
      // from cache (handled by onMutate).
      if (photoId.startsWith('optimistic-')) return;

      const { data: photo, error: fetchError } = await supabase
        .from('service_photos')
        .select('storage_path')
        .eq('id', photoId)
        .eq('dealership_id', dealershipId)
        .maybeSingle();
      if (fetchError) throw fetchError;
      if (!photo) throw new Error('Fotografie negăsită');

      const { data: deleted, error: dbError } = await supabase
        .from('service_photos')
        .delete()
        .eq('id', photoId)
        .eq('dealership_id', dealershipId)
        .select('id')
        .maybeSingle();
      if (dbError) throw dbError;
      if (!deleted) throw new Error('Fotografia nu a fost găsită');

      const { error: removeError } = await supabase.storage
        .from(BUCKET)
        .remove([photo.storage_path]);
      if (removeError) throw removeError;
    },
    onMutate: async (photoId) => {
      await queryClient.cancelQueries({
        queryKey: ['service-photos', serviceOrderId, dealershipId],
      });
      const previous = queryClient.getQueryData<ServicePhoto[]>([
        'service-photos',
        serviceOrderId,
        dealershipId,
      ]);
      queryClient.setQueryData<ServicePhoto[]>(
        ['service-photos', serviceOrderId, dealershipId],
        (old = []) => old.filter((p) => p.id !== photoId)
      );
      return { previous };
    },
    onError: (err, _photoId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(
          ['service-photos', serviceOrderId, dealershipId],
          context.previous
        );
      }
      aratEroarea(err, 'Nu s-a putut șterge fotografia.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: ['service-photos', serviceOrderId, dealershipId],
      });
    },
    onSuccess: () => {
      toast.success('Foto ștearsă');
    },
  });

  return { photos, isLoading, uploadPhoto, updatePhoto, deletePhoto };
}
