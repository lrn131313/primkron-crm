import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  applyOptimisticTestDriveUpdate,
  invalidateTestDriveCaches,
  type MutationContext,
  rollbackOptimisticTestDriveUpdate,
} from '@/features/test-drives/lib/testDriveMutationHelpers';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';

// ─── Checklist ───

export interface TestDriveChecklist {
  id_verified: boolean;
  agreement_signed: boolean;
  insurance_active: boolean;
}

const DEFAULT_CHECKLIST: TestDriveChecklist = {
  id_verified: false,
  agreement_signed: false,
  insurance_active: false,
};

export function parseChecklist(raw: unknown): TestDriveChecklist {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CHECKLIST };
  const obj = raw as Record<string, unknown>;
  return {
    id_verified: obj.id_verified === true,
    agreement_signed: obj.agreement_signed === true,
    insurance_active: obj.insurance_active === true,
  };
}

export function useUpdateChecklist() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation<
    { id: string; customer_id: string | null; car_id: string | null },
    unknown,
    { id: string; checklist: TestDriveChecklist },
    MutationContext
  >({
    mutationFn: async ({ id, checklist }) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID required');
      const { data, error } = await supabase
        .from('test_drives')
        .update({
          test_drive_checklist: checklist as unknown as Record<string, unknown>,
          updated_at: new Date().toISOString(),
        } as Record<string, unknown>)
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id)
        .select('id, customer_id, car_id')
        .single();
      if (error) throw error;
      return data as { id: string; customer_id: string | null; car_id: string | null };
    },
    onMutate: async ({ id, checklist }) => {
      if (!profile?.dealership_id) return undefined;
      return applyOptimisticTestDriveUpdate(queryClient, id, profile.dealership_id, {
        test_drive_checklist: checklist as unknown as Record<string, boolean>,
      });
    },
    onSuccess: async (data) => {
      invalidateTestDriveCaches(queryClient, {
        id: data.id,
        customerId: data.customer_id,
        carId: data.car_id,
        dealershipId: profile?.dealership_id,
      });
      if (profile) {
        await logActivity({
          actionType: 'checklist_updated',
          entityType: 'test_drive',
          entityId: data.id,
          description: 'Test drive actualizat: checklist',
          customerId: data.customer_id || undefined,
          carId: data.car_id || undefined,
        });
        queryClient.invalidateQueries({ queryKey: queryKeys.testDriveActivityPrefix });
      }
    },
    onError: (_err, variables, ctx) => {
      rollbackOptimisticTestDriveUpdate(queryClient, ctx, variables.id, profile?.dealership_id);
      toast.error('Eroare la salvarea checklistului');
    },
  });
}

// ─── Customer Feedback ───

export function useUpdateCustomerFeedback() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation<
    { id: string; customer_id: string | null; car_id: string | null },
    unknown,
    { id: string; feedback: string },
    MutationContext
  >({
    mutationFn: async ({ id, feedback }) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID required');
      const { data, error } = await supabase
        .from('test_drives')
        .update({
          customer_feedback: feedback,
          updated_at: new Date().toISOString(),
        } as Record<string, unknown>)
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id)
        .select('id, customer_id, car_id')
        .single();
      if (error) throw error;
      return data as { id: string; customer_id: string | null; car_id: string | null };
    },
    onMutate: async ({ id, feedback }) => {
      if (!profile?.dealership_id) return undefined;
      return applyOptimisticTestDriveUpdate(queryClient, id, profile.dealership_id, {
        customer_feedback: feedback,
      });
    },
    onSuccess: async (data) => {
      invalidateTestDriveCaches(queryClient, {
        id: data.id,
        customerId: data.customer_id,
        carId: data.car_id,
        dealershipId: profile?.dealership_id,
      });
      toast.success('Feedback salvat');
      if (profile) {
        await logActivity({
          actionType: 'customer_feedback_updated',
          entityType: 'test_drive',
          entityId: data.id,
          description: 'Test drive actualizat: feedback client',
          customerId: data.customer_id || undefined,
          carId: data.car_id || undefined,
        });
        queryClient.invalidateQueries({ queryKey: queryKeys.testDriveActivityPrefix });
      }
    },
    onError: (_err, variables, ctx) => {
      rollbackOptimisticTestDriveUpdate(queryClient, ctx, variables.id, profile?.dealership_id);
      toast.error('Eroare la salvarea feedback-ului');
    },
  });
}

// ─── Activity Log ───

export interface ActivityEntry {
  id: string;
  action_type: string;
  description: string | null;
  user_name: string | null;
  created_at: string | null;
  metadata: Record<string, unknown> | null;
}

export function useTestDriveActivity(testDriveId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.testDriveActivity(testDriveId),
    queryFn: async () => {
      if (!testDriveId) return [];
      const { data, error } = await supabase
        .from('activity_log')
        .select('id, action_type, description, user_name, created_at, metadata')
        .eq('entity_type', 'test_drive')
        .eq('entity_id', testDriveId)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data || []) as ActivityEntry[];
    },
    enabled: !!testDriveId,
  });
}

export function useLogTestDriveActivity() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      testDriveId,
      actionType,
      description,
      metadata,
      customerId,
      carId,
    }: {
      testDriveId: string;
      actionType: string;
      description: string;
      metadata?: Record<string, unknown>;
      customerId?: string;
      carId?: string | null;
    }) => {
      await logActivity({
        actionType,
        entityType: 'test_drive',
        entityId: testDriveId,
        description,
        metadata,
        customerId,
        carId: carId || undefined,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.testDriveActivityPrefix });
    },
  });
}

// ─── Attachments ───

export interface ContractAttachment {
  id: string;
  contract_id: string | null;
  test_drive_id: string | null;
  file_name: string;
  file_size: number | null;
  file_type: string | null;
  storage_path: string;
  created_at: string | null;
}

export function useContractAttachments(testDriveId: string | undefined) {
  return useQuery({
    queryKey: ['contract-attachments', testDriveId],
    queryFn: async () => {
      if (!testDriveId) return [];
      const { data, error } = await supabase
        .from('contract_attachments')
        .select(
          'id, contract_id, test_drive_id, file_name, file_size, file_type, storage_path, created_at'
        )
        .eq('test_drive_id', testDriveId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data || []) as ContractAttachment[];
    },
    enabled: !!testDriveId,
  });
}

export function useUploadAttachment() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async ({ contractId, file }: { contractId: string; file: File }) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID required');

      const ext = file.name.includes('.') ? file.name.split('.').pop() : '';
      const suffix = ext ? `.${ext}` : '';
      const storagePath = `${profile.dealership_id}/${contractId}/${crypto.randomUUID()}${suffix}`;

      const { error: uploadError } = await supabase.storage
        .from('test-drive-documents')
        .upload(storagePath, file);
      if (uploadError) throw uploadError;

      const { error: dbError } = await supabase.from('contract_attachments').insert({
        test_drive_id: contractId,
        dealership_id: profile.dealership_id,
        uploaded_by: profile.id,
        file_name: file.name,
        file_size: file.size,
        file_type: file.type,
        storage_path: storagePath,
      });
      if (dbError) {
        // Clean up orphaned file from storage
        await supabase.storage.from('test-drive-documents').remove([storagePath]);
        throw dbError;
      }

      return { contractId, fileName: file.name };
    },
    onSuccess: async (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contractAttachmentsPrefix });
      toast.success('Document încărcat');
      if (profile && result) {
        await logActivity({
          actionType: 'attachment_uploaded',
          entityType: 'test_drive',
          entityId: result.contractId,
          description: `Test drive actualizat: document încărcat (${result.fileName})`,
          metadata: { file_name: result.fileName },
        });
        queryClient.invalidateQueries({ queryKey: queryKeys.testDriveActivityPrefix });
      }
    },
    onError: () => {
      toast.error('Eroare la încărcarea documentului');
    },
  });
}

export function useDeleteAttachment() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async ({ id }: { id: string; storagePath?: string }) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID required');
      // Fetch the row scoped by dealership — prevents caller-supplied storagePath
      // from targeting another tenant's file (IDOR). Source the storage_path
      // from the authoritative DB row, not the caller.
      const { data: att, error: fetchErr } = await supabase
        .from('contract_attachments')
        .select('test_drive_id, file_name, storage_path')
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id)
        .maybeSingle();
      if (fetchErr) throw fetchErr;
      if (!att) throw new Error('Fișierul nu a fost găsit.');
      // Delete DB row first (scoped); only remove from storage if the delete
      // matched exactly this row.
      const { error: delErr, count } = await supabase
        .from('contract_attachments')
        .delete({ count: 'exact' })
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id);
      if (delErr) throw delErr;
      if (count === 0) throw new Error('Fișierul nu a fost șters.');
      // Now safely remove from storage using the server-sourced path.
      const { error: storageErr } = await supabase.storage
        .from('test-drive-documents')
        .remove([att.storage_path]);
      if (storageErr) {
        // Log but don't fail — DB row already deleted
        console.error('Storage cleanup failed', storageErr);
      }
      return att;
    },
    onSuccess: async (att) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contractAttachmentsPrefix });
      toast.success('Document șters');
      if (profile && att?.test_drive_id) {
        await logActivity({
          actionType: 'attachment_deleted',
          entityType: 'test_drive',
          entityId: att.test_drive_id,
          description: `Test drive actualizat: document șters (${att.file_name})`,
          metadata: { file_name: att.file_name },
        });
        queryClient.invalidateQueries({ queryKey: queryKeys.testDriveActivityPrefix });
      }
    },
    onError: () => {
      toast.error('Eroare la ștergerea documentului');
    },
  });
}

export async function getAttachmentSignedUrl(storagePath: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from('test-drive-documents')
    .createSignedUrl(storagePath, 3600);
  if (error) return null;
  return data.signedUrl;
}

/**
 * Resolve a signed URL for a single attachment storage path.
 * Cached for 50 minutes (URL valid 1h, refetch a bit earlier to avoid edge-of-expiry).
 */
export function useSignedAttachmentUrl(storagePath: string | null | undefined) {
  return useQuery({
    queryKey: ['attachment-signed-url', storagePath],
    queryFn: async () => (storagePath ? getAttachmentSignedUrl(storagePath) : null),
    enabled: !!storagePath,
    staleTime: 50 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  });
}
