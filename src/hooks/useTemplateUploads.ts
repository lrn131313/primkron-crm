import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import type { ContractType } from '@/hooks/useContracts';
import { supabase } from '@/integrations/supabase/client';

/**
 * D-U6 Slice 6b — Template intray.
 *
 * Dealers upload their existing PDF/DOCX contracts so the SaaS owner
 * (role `saas_admin`) can transcribe them into Tiptap on the
 * dealership's behalf and publish as the dealership's default template.
 *
 * Workflow on the row:
 *   `pending`  → freshly uploaded, dealer can still cancel via DELETE
 *   `in_review`→ saas_admin called `claim_template_upload`, dealer can no
 *                longer delete
 *   `processed`→ saas_admin called `mark_template_upload_processed`,
 *                `resulting_template_id` points at the published template
 *   `rejected` → saas_admin called `reject_template_upload`, `notes`
 *                surfaces the reason to the dealer
 *
 * The `useAdminTemplateUploads` query lives on the saas_admin side and
 * lists every dealership's uploads. Both queries point at the same RLS
 * policies — saas_admin sees everyone, dealers see their own.
 */

export type TemplateUploadStatus = 'pending' | 'in_review' | 'processed' | 'rejected';

export interface TemplateUpload {
  id: string;
  dealership_id: string;
  document_type: ContractType;
  original_filename: string;
  storage_path: string;
  mime_type: string;
  file_size: number;
  status: TemplateUploadStatus;
  notes: string | null;
  uploaded_by: string | null;
  uploaded_at: string;
  processed_by: string | null;
  processed_at: string | null;
  resulting_template_id: string | null;
  created_at: string;
  updated_at: string;
}

const ALLOWED_MIME = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
]);
const MAX_FILE_BYTES = 20 * 1024 * 1024;

const DEALER_QK = (dealershipId?: string) => ['template-uploads', 'dealer', dealershipId] as const;
const ADMIN_QK = ['template-uploads', 'admin'] as const;

// ── Dealer-facing queries ─────────────────────────────────────────────────

export const useTemplateUploads = () => {
  const { profile } = useAuth();
  return useQuery({
    queryKey: DEALER_QK(profile?.dealership_id),
    enabled: !!profile?.dealership_id,
    queryFn: async (): Promise<TemplateUpload[]> => {
      if (!profile?.dealership_id) return [];
      const { data, error } = await supabase
        .from('dealership_template_uploads')
        .select('*')
        .eq('dealership_id', profile.dealership_id)
        .order('uploaded_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as TemplateUpload[];
    },
  });
};

interface UploadInput {
  file: File;
  document_type: ContractType;
}

export const useUploadTemplate = () => {
  const queryClient = useQueryClient();
  const { profile, user } = useAuth();

  return useMutation({
    mutationFn: async (input: UploadInput): Promise<TemplateUpload> => {
      if (!profile?.dealership_id || !user?.id) {
        throw new Error('Nu ești autentificat');
      }
      if (!ALLOWED_MIME.has(input.file.type)) {
        throw new Error('Format invalid. Acceptăm doar PDF sau DOCX.');
      }
      if (input.file.size > MAX_FILE_BYTES) {
        throw new Error('Fișierul depășește 20 MB.');
      }

      // 1. Reserve a row id so storage path is deterministic + dedupe-safe.
      const reservedId = crypto.randomUUID();
      const ext = input.file.name.split('.').pop()?.toLowerCase() ?? 'pdf';
      const storagePath = `${profile.dealership_id}/${reservedId}.${ext}`;

      // 2. Upload file
      const { error: uploadErr } = await supabase.storage
        .from('template-uploads')
        .upload(storagePath, input.file, {
          contentType: input.file.type,
          upsert: false,
        });
      if (uploadErr) throw uploadErr;

      // 3. Insert row referencing the file
      const { data, error: insertErr } = await supabase
        .from('dealership_template_uploads')
        .insert({
          id: reservedId,
          dealership_id: profile.dealership_id,
          document_type: input.document_type,
          original_filename: input.file.name,
          storage_path: storagePath,
          mime_type: input.file.type,
          file_size: input.file.size,
          status: 'pending',
          uploaded_by: user.id,
        })
        .select('*')
        .single();
      if (insertErr) {
        // Best-effort cleanup of the orphan storage object — RLS allows
        // self-delete inside the dealership prefix.
        await supabase.storage.from('template-uploads').remove([storagePath]);
        throw insertErr;
      }
      return data as unknown as TemplateUpload;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: DEALER_QK(profile?.dealership_id) });
      queryClient.invalidateQueries({ queryKey: ADMIN_QK });
      toast.success('Document încărcat. Echipa noastră îl prelucrează în maxim 48h.');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Eroare la încărcarea documentului');
    },
  });
};

export const useDeleteTemplateUpload = () => {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (upload: TemplateUpload) => {
      // RLS only allows DELETE while status='pending', enforced server side.
      const { error } = await supabase
        .from('dealership_template_uploads')
        .delete()
        .eq('id', upload.id);
      if (error) throw error;

      // Storage cleanup — RLS allows self-delete inside own prefix.
      await supabase.storage.from('template-uploads').remove([upload.storage_path]);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: DEALER_QK(profile?.dealership_id) });
      queryClient.invalidateQueries({ queryKey: ADMIN_QK });
      toast.success('Încărcare anulată');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Eroare la anulare');
    },
  });
};

// ── Signed URL helper ─────────────────────────────────────────────────────

export const getTemplateUploadSignedUrl = async (storagePath: string): Promise<string> => {
  const { data, error } = await supabase.storage
    .from('template-uploads')
    .createSignedUrl(storagePath, 3600);
  if (error) throw error;
  if (!data?.signedUrl) throw new Error('Nu s-a putut genera link-ul de descărcare');
  return data.signedUrl;
};

// ── Admin-facing queries ──────────────────────────────────────────────────

export interface AdminTemplateUpload extends TemplateUpload {
  dealership_name: string | null;
  uploaded_by_name: string | null;
}

export const useAdminTemplateUploads = (statusFilter?: TemplateUploadStatus | 'all') => {
  return useQuery({
    queryKey: [...ADMIN_QK, statusFilter ?? 'all'],
    queryFn: async (): Promise<AdminTemplateUpload[]> => {
      let query = supabase
        .from('dealership_template_uploads')
        .select(
          `
          *,
          dealership:dealerships(company_name),
          uploaded_profile:profiles!dealership_template_uploads_uploaded_by_fkey(full_name)
        `
        )
        .order('uploaded_at', { ascending: false });

      if (statusFilter && statusFilter !== 'all') {
        query = query.eq('status', statusFilter);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []).map((row) => {
        const r = row as unknown as TemplateUpload & {
          dealership: { company_name: string | null } | null;
          uploaded_profile: { full_name: string | null } | null;
        };
        return {
          ...r,
          dealership_name: r.dealership?.company_name ?? null,
          uploaded_by_name: r.uploaded_profile?.full_name ?? null,
        };
      });
    },
  });
};

// ── Admin status transitions ──────────────────────────────────────────────

export const useClaimTemplateUpload = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.rpc('claim_template_upload', { p_id: id });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_QK });
    },
    onError: (error: Error) => toast.error(error.message || 'Eroare'),
  });
};

interface MarkProcessedInput {
  id: string;
  templateId?: string | null;
  notes?: string | null;
}

export const useMarkTemplateUploadProcessed = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: MarkProcessedInput) => {
      const { data, error } = await supabase.rpc('mark_template_upload_processed', {
        p_id: input.id,
        p_template_id: input.templateId ?? null,
        p_notes: input.notes ?? null,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_QK });
      toast.success('Marcată ca prelucrată');
    },
    onError: (error: Error) => toast.error(error.message || 'Eroare'),
  });
};

interface RejectInput {
  id: string;
  notes: string;
}

export const useRejectTemplateUpload = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: RejectInput) => {
      const { data, error } = await supabase.rpc('reject_template_upload', {
        p_id: input.id,
        p_notes: input.notes,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ADMIN_QK });
      toast.success('Marcată ca respinsă');
    },
    onError: (error: Error) => toast.error(error.message || 'Eroare'),
  });
};
