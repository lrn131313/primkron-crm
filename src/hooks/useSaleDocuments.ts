import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';
import { validateFileMagicBytes } from '@/lib/fileValidation';

interface SaleDocument {
  id: string;
  sale_id: string;
  dealership_id: string;
  file_name: string;
  /**
   * Storage key inside the (private) `sale-files` bucket — source of truth
   * for displaying and deleting the object. Format:
   * `${dealership_id}/sales/${saleId}/<uuid-prefixed-name>`. Always non-null.
   */
  storage_path: string;
  file_type: string | null;
  file_size: number | null;
  description: string | null;
  /**
   * Optional CRM-document-type tag (slug from `CONTRACT_TYPES`). `null` =
   * generic upload ("Alt tip"). Set on upload via `DocumentTypeTagSelect`.
   */
  crm_document_type: string | null;
  uploaded_by: string | null;
  created_at: string;
}

export type { SaleDocument };

function sanitizedExtension(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot < 0 || dot === fileName.length - 1) return '';
  const raw = fileName.slice(dot + 1).toLowerCase();
  const safe = raw.replace(/[^a-z0-9]/g, '').slice(0, 12);
  return safe ? `.${safe}` : '';
}

export function useSaleDocuments(saleId: string, options?: { enabled?: boolean }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const dealershipId = profile?.dealership_id;

  const {
    data: documents = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['sale-documents', saleId, dealershipId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('sale_documents')
        .select('*')
        .eq('sale_id', saleId)
        .eq('dealership_id', dealershipId!)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as SaleDocument[];
    },
    enabled: !!saleId && !!dealershipId && options?.enabled !== false,
  });

  const uploadDocument = useMutation({
    mutationFn: async (input: { file: File; crmDocumentType?: string | null }) => {
      const { file, crmDocumentType } = input;
      if (!dealershipId) throw new Error('No dealership');

      const isValid = await validateFileMagicBytes(file);
      if (!isValid) throw new Error('Fișier invalid — conținutul nu corespunde tipului declarat.');

      // Path format is part of the Storage RLS contract:
      //   `(storage.foldername(name))[1]` must equal the caller's dealership_id.
      // Don't reorder these segments without updating the `sale_files_*` policies.
      const storagePath = `${dealershipId}/sales/${saleId}/${crypto.randomUUID()}${sanitizedExtension(file.name)}`;
      const { error: uploadError } = await supabase.storage
        .from('sale-files')
        .upload(storagePath, file);
      if (uploadError) throw uploadError;

      // Bucket is private — display via short-lived signed URLs (see the
      // companion hook below). Storage upload happens before the DB insert;
      // best-effort cleanup on insert failure to avoid orphan files.
      try {
        const { data, error } = await supabase
          .from('sale_documents')
          .insert({
            sale_id: saleId,
            dealership_id: dealershipId,
            file_name: file.name,
            storage_path: storagePath,
            file_type: file.type,
            file_size: file.size,
            crm_document_type: crmDocumentType ?? null,
            uploaded_by: profile?.id ?? null,
          })
          .select()
          .single();
        if (error) throw error;
        return data;
      } catch (err) {
        try {
          await supabase.storage.from('sale-files').remove([storagePath]);
        } catch {
          // Best-effort.
        }
        throw err;
      }
    },
    onSuccess: () => {
      toast.success('Document încărcat cu succes.');
      queryClient.invalidateQueries({ queryKey: ['sale-documents', saleId] });
    },
    onError: (error: Error) => {
      aratEroarea(error, 'Nu s-a putut încărca documentul.');
    },
  });

  const deleteDocument = useMutation({
    mutationFn: async (docId: string) => {
      if (!dealershipId) throw new Error('No dealership');

      const { data: doc, error: fetchError } = await supabase
        .from('sale_documents')
        .select('storage_path')
        .eq('id', docId)
        .eq('dealership_id', dealershipId)
        .maybeSingle();
      if (fetchError) throw fetchError;
      if (!doc) throw new Error('Documentul nu a fost găsit.');

      if (doc.storage_path) {
        const { error: removeError } = await supabase.storage
          .from('sale-files')
          .remove([doc.storage_path]);
        if (removeError) throw removeError;
      }

      const { data: deleted, error } = await supabase
        .from('sale_documents')
        .delete()
        .eq('id', docId)
        .eq('dealership_id', dealershipId)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!deleted) throw new Error('Documentul nu a fost găsit.');
    },
    onSuccess: () => {
      toast.success('Document șters.');
      queryClient.invalidateQueries({ queryKey: ['sale-documents', saleId] });
    },
    onError: (err: Error) => {
      aratEroarea(err, 'Nu s-a putut șterge documentul.');
    },
  });

  return { documents, isLoading, isError, uploadDocument, deleteDocument };
}

const SIGNED_URL_TTL_SECONDS = 3600;
const SIGNED_URL_CACHE_MS = 50 * 60 * 1000;

/**
 * Resolve a `sale-files` object to a fresh signed URL. Pass the document's
 * `storage_path`. Caching matches the Customer pattern (50min under the 1h TTL).
 */
export function useSaleDocumentSignedUrl(doc: SaleDocument | null) {
  const storagePath = doc?.storage_path ?? null;

  return useQuery({
    queryKey: ['sale-document-signed-url', storagePath],
    queryFn: async () => {
      if (!storagePath) return null;
      const { data } = await supabase.storage
        .from('sale-files')
        .createSignedUrl(storagePath, SIGNED_URL_TTL_SECONDS);
      return data?.signedUrl ?? null;
    },
    enabled: !!storagePath,
    staleTime: SIGNED_URL_CACHE_MS,
    gcTime: SIGNED_URL_CACHE_MS,
  });
}
