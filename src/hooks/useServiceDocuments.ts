import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { validateFileMagicBytes } from '@/lib/fileValidation';

export interface ServiceDocument {
  id: string;
  service_order_id: string;
  dealership_id: string;
  file_name: string;
  file_url: string;
  storage_path: string | null;
  file_type: string | null;
  file_size: number | null;
  description: string | null;
  uploaded_by: string | null;
  created_at: string;
  deleted_at: string | null;
}

const BUCKET = 'service-files';
const SIGNED_URL_TTL_SECONDS = 60 * 60; // 1 hour

/** Sanitize a filename extension to `[a-z0-9]{1,12}`, fall back to `bin`. */
function sanitizedExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0) return '.bin';
  const ext = fileName.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!ext) return '.bin';
  return `.${ext.slice(0, 12)}`;
}

/** Returns a signed URL for a service document storage_path. Caches per-path
 *  for 50 min so remounts and multi-row lists don't re-issue Storage calls. */
export function useServiceDocumentSignedUrl(storagePath: string | null | undefined) {
  return useQuery({
    queryKey: ['service-document-signed-url', storagePath],
    enabled: !!storagePath,
    staleTime: 50 * 60 * 1000, // 50 min — URL TTL is 60 min
    gcTime: 50 * 60 * 1000,
    queryFn: async () => {
      if (!storagePath) return null;
      const { data, error } = await supabase.storage
        .from(BUCKET)
        .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
      if (error) throw error;
      return data?.signedUrl ?? null;
    },
  });
}

export function useServiceDocuments(serviceOrderId: string, options?: { enabled?: boolean }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;

  const {
    data: documents = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['service-documents', serviceOrderId, dealershipId],
    queryFn: async () => {
      if (!serviceOrderId || !dealershipId) return [];
      const { data, error } = await supabase
        .from('service_documents')
        .select('*')
        .eq('service_order_id', serviceOrderId)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as ServiceDocument[];
    },
    enabled: !!serviceOrderId && !!dealershipId && options?.enabled !== false,
  });

  const uploadDocument = useMutation({
    mutationFn: async (file: File) => {
      if (!dealershipId || !profile?.id) throw new Error('Utilizator neautentificat');

      const isValid = await validateFileMagicBytes(file);
      if (!isValid) {
        throw new Error('Fișier invalid — conținutul nu corespunde tipului declarat.');
      }

      const ext = sanitizedExtension(file.name);
      const storagePath = `${dealershipId}/service/${serviceOrderId}/${crypto.randomUUID()}${ext}`;

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(storagePath, file);
      if (uploadError) throw uploadError;

      try {
        const { data, error } = await supabase
          .from('service_documents')
          .insert({
            service_order_id: serviceOrderId,
            dealership_id: dealershipId,
            file_name: file.name,
            file_url: storagePath, // Kept for backward-compat readers; private bucket so URL isn't public.
            storage_path: storagePath,
            file_type: file.type,
            file_size: file.size,
            uploaded_by: profile.id,
          })
          .select()
          .single();
        if (error) throw error;
        return data as ServiceDocument;
      } catch (insertErr) {
        // Best-effort cleanup of the orphan file on insert failure.
        await supabase.storage.from(BUCKET).remove([storagePath]);
        throw insertErr;
      }
    },
    onSuccess: () => {
      toast.success('Document încărcat cu succes.');
      queryClient.invalidateQueries({
        queryKey: ['service-documents', serviceOrderId, dealershipId],
      });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Nu s-a putut încărca documentul.');
    },
  });

  const deleteDocument = useMutation({
    mutationFn: async (docId: string) => {
      if (!dealershipId) throw new Error('Dealership invalid');

      // Soft-delete the row first so PII becomes unreachable even if the
      // storage remove fails. `storage_path` lands in migration
      // 20260514220000; the type cast keeps us forward-compatible.
      const { data: docRaw, error: fetchError } = await supabase
        .from('service_documents')
        .select('*')
        .eq('id', docId)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .single();
      if (fetchError) throw fetchError;
      const doc = docRaw as ServiceDocument;

      const { data: updated, error: updateError } = await supabase
        .from('service_documents')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', docId)
        .eq('dealership_id', dealershipId)
        .is('deleted_at', null)
        .select('id')
        .maybeSingle();
      if (updateError) throw updateError;
      if (!updated) throw new Error('Documentul nu a fost găsit');

      // Now remove from storage. Prefer storage_path; fall back to extracting
      // from legacy file_url for pre-backfill rows.
      const storagePath =
        doc.storage_path ||
        decodeURIComponent(doc.file_url.split(`/${BUCKET}/`)[1] || '') ||
        null;
      if (storagePath) {
        const { error: removeError } = await supabase.storage
          .from(BUCKET)
          .remove([storagePath]);
        if (removeError) throw removeError;
      }
    },
    onSuccess: () => {
      toast.success('Document șters.');
      queryClient.invalidateQueries({
        queryKey: ['service-documents', serviceOrderId, dealershipId],
      });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Nu s-a putut șterge documentul.');
    },
  });

  return { documents, isLoading, isError, uploadDocument, deleteDocument };
}
