import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { validateFileMagicBytes } from '@/lib/fileValidation';
import { toast } from 'sonner';

interface CustomerDocument {
  id: string;
  customer_id: string;
  deal_id: string | null;
  dealership_id: string;
  file_name: string;
  file_url: string;
  file_type: string | null;
  file_size: number | null;
  description: string | null;
  uploaded_by: string | null;
  created_at: string;
  deleted_at: string | null;
}

export type { CustomerDocument };

export function useCustomerDocuments(customerId: string, options?: { enabled?: boolean }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const {
    data: documents = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['customer-documents', customerId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('customer_documents')
        .select('*')
        .eq('customer_id', customerId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as CustomerDocument[];
    },
    enabled: !!customerId && options?.enabled !== false,
  });

  const uploadDocument = useMutation({
    mutationFn: async (file: File) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const isValid = await validateFileMagicBytes(file);
      if (!isValid) throw new Error('Fișier invalid — conținutul nu corespunde tipului declarat.');

      // NOTE: The Supabase Storage bucket "customer-files" must be created manually
      // in the Supabase dashboard before uploads will work.
      const filePath = `${profile.dealership_id}/customers/${customerId}/${Date.now()}-${file.name}`;
      const { error: uploadError } = await supabase.storage
        .from('customer-files')
        .upload(filePath, file);
      if (uploadError) throw uploadError;

      // Get public URL
      const { data: urlData } = supabase.storage.from('customer-files').getPublicUrl(filePath);

      // Insert record
      const { data, error } = await supabase
        .from('customer_documents')
        .insert({
          customer_id: customerId,
          dealership_id: profile.dealership_id,
          file_name: file.name,
          file_url: urlData.publicUrl,
          file_type: file.type,
          file_size: file.size,
          uploaded_by: profile.id,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success('Document încărcat cu succes.');
      queryClient.invalidateQueries({ queryKey: ['customer-documents', customerId] });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Nu s-a putut încărca documentul.');
    },
  });

  const deleteDocument = useMutation({
    mutationFn: async (docId: string) => {
      // Get the file URL to extract storage path
      const { data: doc, error: fetchError } = await supabase
        .from('customer_documents')
        .select('file_url')
        .eq('id', docId)
        .single();
      if (fetchError) throw fetchError;

      // Extract storage path from public URL
      const url = doc.file_url;
      const bucketPath = url.split('/customer-files/')[1];
      if (bucketPath) {
        await supabase.storage.from('customer-files').remove([decodeURIComponent(bucketPath)]);
      }

      // Hard delete from DB
      const { error } = await supabase.from('customer_documents').delete().eq('id', docId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Document șters.');
      queryClient.invalidateQueries({ queryKey: ['customer-documents', customerId] });
    },
    onError: () => {
      toast.error('Nu s-a putut șterge documentul.');
    },
  });

  return { documents, isLoading, isError, uploadDocument, deleteDocument };
}
