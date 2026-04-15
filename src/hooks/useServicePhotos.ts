import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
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

export function useServicePhotos(serviceOrderId: string | null) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const { data: photos = [], isLoading } = useQuery({
    queryKey: ['service-photos', serviceOrderId],
    queryFn: async () => {
      if (!serviceOrderId) return [];
      const { data, error } = await supabase
        .from('service_photos')
        .select('*')
        .eq('service_order_id', serviceOrderId)
        .order('photo_type', { ascending: true })
        .order('sort_order', { ascending: true });
      if (error) throw error;

      // Generate signed URLs in a single batch request
      const rows = (data || []) as ServicePhoto[];
      if (rows.length === 0) return rows;

      const paths = rows.map((p) => p.storage_path);
      const { data: signedData } = await supabase.storage
        .from('service-photos')
        .createSignedUrls(paths, 3600);

      const urlMap = new Map<string, string>();
      signedData?.forEach((s) => {
        if (s.signedUrl) urlMap.set(s.path, s.signedUrl);
      });

      return rows.map((photo) => ({
        ...photo,
        url: urlMap.get(photo.storage_path) || undefined,
      }));
    },
    enabled: !!serviceOrderId,
  });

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
      if (!profile?.dealership_id || !profile?.id || !serviceOrderId)
        throw new Error('Date invalide');

      const extension = file.name.split('.').pop() || 'jpg';
      const uuid = crypto.randomUUID();
      const storagePath = `${profile.dealership_id}/${serviceOrderId}/${uuid}.${extension}`;

      // Upload to storage
      const { error: uploadError } = await supabase.storage
        .from('service-photos')
        .upload(storagePath, file);
      if (uploadError) throw uploadError;

      // Query DB for current max sort_order to avoid race conditions with concurrent uploads
      const { data: maxData } = await supabase
        .from('service_photos')
        .select('sort_order')
        .eq('service_order_id', serviceOrderId)
        .eq('photo_type', photoType)
        .order('sort_order', { ascending: false })
        .limit(1)
        .single();
      const nextSortOrder = (maxData?.sort_order ?? -1) + 1;

      // Insert row — cleanup storage if DB insert fails
      const { data, error } = await supabase
        .from('service_photos')
        .insert({
          service_order_id: serviceOrderId,
          dealership_id: profile.dealership_id,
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
        // Cleanup orphaned file
        await supabase.storage.from('service-photos').remove([storagePath]);
        throw error;
      }
      return data as ServicePhoto;
    },
    onMutate: async ({ file, photoType, description }) => {
      await queryClient.cancelQueries({ queryKey: ['service-photos', serviceOrderId] });
      const previous = queryClient.getQueryData<ServicePhoto[]>(['service-photos', serviceOrderId]);
      const objectUrl = URL.createObjectURL(file);
      queryClient.setQueryData<ServicePhoto[]>(['service-photos', serviceOrderId], (old = []) => [
        ...old,
        {
          id: `optimistic-${Date.now()}`,
          service_order_id: serviceOrderId!,
          dealership_id: profile?.dealership_id || '',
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
      ]);
      return { previous, objectUrl };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['service-photos', serviceOrderId], context.previous);
      }
      if (context?.objectUrl) URL.revokeObjectURL(context.objectUrl);
      toast.error('Eroare la încărcarea fotografiei.');
    },
    onSettled: (_data, _err, _vars, context) => {
      if (context?.objectUrl) URL.revokeObjectURL(context.objectUrl);
      queryClient.invalidateQueries({ queryKey: ['service-photos', serviceOrderId] });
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
      const updates: { description?: string; sort_order?: number } = {};
      if (description !== undefined) updates.description = description;
      if (sort_order !== undefined) updates.sort_order = sort_order;

      const { error } = await supabase.from('service_photos').update(updates).eq('id', photoId);
      if (error) throw error;
    },
    onMutate: async ({ photoId, description, sort_order }) => {
      await queryClient.cancelQueries({ queryKey: ['service-photos', serviceOrderId] });
      const previous = queryClient.getQueryData<ServicePhoto[]>(['service-photos', serviceOrderId]);
      queryClient.setQueryData<ServicePhoto[]>(['service-photos', serviceOrderId], (old = []) =>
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
    onError: (_err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['service-photos', serviceOrderId], context.previous);
      }
      toast.error('Nu s-a putut actualiza fotografia.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['service-photos', serviceOrderId] });
    },
    onSuccess: () => {
      toast.success('Foto actualizată');
    },
  });

  const deletePhoto = useMutation({
    mutationFn: async (photoId: string) => {
      // Optimistic entries have IDs like 'optimistic-xxx' — skip DB delete,
      // just remove from cache (handled by onMutate)
      if (photoId.startsWith('optimistic-')) return;

      // Fetch storage_path from DB (not cache) to avoid stale/empty cache issues
      const { data: photo, error: fetchError } = await supabase
        .from('service_photos')
        .select('storage_path')
        .eq('id', photoId)
        .single();
      if (fetchError || !photo) throw new Error('Fotografie negăsită');

      // Delete from storage first (best-effort)
      await supabase.storage.from('service-photos').remove([photo.storage_path]);

      // Delete DB row (authoritative)
      const { error } = await supabase.from('service_photos').delete().eq('id', photoId);
      if (error) throw error;
    },
    onMutate: async (photoId) => {
      await queryClient.cancelQueries({ queryKey: ['service-photos', serviceOrderId] });
      const previous = queryClient.getQueryData<ServicePhoto[]>(['service-photos', serviceOrderId]);
      queryClient.setQueryData<ServicePhoto[]>(['service-photos', serviceOrderId], (old = []) =>
        old.filter((p) => p.id !== photoId)
      );
      return { previous };
    },
    onError: (_err, _photoId, context) => {
      if (context?.previous) {
        queryClient.setQueryData(['service-photos', serviceOrderId], context.previous);
      }
      toast.error('Nu s-a putut șterge fotografia.');
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['service-photos', serviceOrderId] });
    },
    onSuccess: () => {
      toast.success('Foto ștearsă');
    },
  });

  return { photos, isLoading, uploadPhoto, updatePhoto, deletePhoto };
}
