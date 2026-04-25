import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

/**
 * Upload a batch of incident files atomically: rolls back any successful
 * storage uploads if any step (storage or DB insert) later fails.
 * Returns the list of inserted DB rows.
 */
async function uploadIncidentFilesAtomic(params: {
  incidentId: string;
  dealershipId: string;
  fileType: 'photo' | 'document';
  files: File[];
}): Promise<void> {
  const { incidentId, dealershipId, fileType, files } = params;
  if (files.length === 0) return;
  const uploadedPaths: string[] = [];
  try {
    for (const file of files) {
      const ext = file.name.includes('.') ? `.${file.name.split('.').pop()}` : '';
      const storagePath = `${dealershipId}/${incidentId}/${fileType}s/${crypto.randomUUID()}${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from('incident-files')
        .upload(storagePath, file);
      if (uploadErr) throw uploadErr;
      uploadedPaths.push(storagePath);

      const { error: dbErr } = await supabase.from('incident_attachments').insert({
        incident_id: incidentId,
        dealership_id: dealershipId,
        file_type: fileType,
        file_name: file.name,
        file_url: storagePath,
        file_size: file.size,
      });
      if (dbErr) throw dbErr;
    }
  } catch (err) {
    if (uploadedPaths.length > 0) {
      const { error: cleanupErr } = await supabase.storage
        .from('incident-files')
        .remove(uploadedPaths);
      if (cleanupErr) {
        // Surface to Sentry — orphans on storage are billable + clutter
        console.error('Incident upload rollback failed', cleanupErr, { uploadedPaths });
      }
      // DB rows that were successfully inserted before the failure remain — clean those too
      await supabase
        .from('incident_attachments')
        .delete()
        .eq('incident_id', incidentId)
        .in('file_url', uploadedPaths)
        .then(({ error }) => {
          if (error) console.error('Incident DB rollback failed', error);
        });
    }
    throw err;
  }
}

// ============================================================================
// TYPES
// ============================================================================

export interface TestDriveIncident {
  id: string;
  test_drive_id: string;
  car_id: string;
  reported_by: string;
  description: string;
  damage_zones: string | null;
  responsible_party: 'client' | 'agent' | 'third_party';
  police_report_number: string | null;
  insurance_policy_number: string | null;
  insurance_type: 'RCA' | 'CASCO' | null;
  insurance_company: string | null;
  service_order_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface IncidentAttachment {
  id: string;
  file_type: 'photo' | 'document';
  file_name: string;
  file_url: string;
  file_size: number | null;
}

export interface IncidentWithAttachments extends TestDriveIncident {
  attachments: IncidentAttachment[];
}

interface CreateIncidentInput {
  test_drive_id: string;
  car_id: string;
  description: string;
  damage_zones?: string;
  responsible_party: 'client' | 'agent' | 'third_party';
  police_report_number?: string;
  insurance_policy_number?: string;
  insurance_type?: 'RCA' | 'CASCO';
  insurance_company?: string;
  km_end?: number | null;
  photos?: File[];
  documents?: File[];
}

interface UpdateIncidentInput {
  id: string;
  description?: string;
  damage_zones?: string;
  responsible_party?: 'client' | 'agent' | 'third_party';
  police_report_number?: string;
  insurance_policy_number?: string;
  insurance_type?: 'RCA' | 'CASCO' | null;
  insurance_company?: string;
}

// ============================================================================
// QUERY: Fetch incident for a test drive
// ============================================================================

export function useTestDriveIncident(testDriveId: string) {
  const { data, isLoading } = useQuery({
    queryKey: queryKeys.testDriveIncident(testDriveId),
    queryFn: async (): Promise<IncidentWithAttachments | null> => {
      if (!testDriveId) return null;

      const { data: incident, error } = await supabase
        .from('test_drive_incidents')
        .select('*')
        .eq('test_drive_id', testDriveId)
        .maybeSingle();

      if (error) throw error;
      if (!incident) return null;

      const { data: attachments, error: attError } = await supabase
        .from('incident_attachments')
        .select('id, file_type, file_name, file_url, file_size')
        .eq('incident_id', incident.id)
        .order('created_at', { ascending: true });

      if (attError) throw attError;

      // Generate signed URLs for private bucket files
      const attachmentsWithUrls = await Promise.all(
        (attachments || []).map(async (att) => {
          // file_url stores the storage path — generate a signed URL (1 hour expiry)
          const isStoragePath = !att.file_url.startsWith('http');
          if (isStoragePath) {
            const { data: signedData } = await supabase.storage
              .from('incident-files')
              .createSignedUrl(att.file_url, 3600);
            return { ...att, file_url: signedData?.signedUrl || att.file_url };
          }
          return att;
        })
      );

      return {
        ...(incident as TestDriveIncident),
        attachments: attachmentsWithUrls as IncidentAttachment[],
      };
    },
    enabled: !!testDriveId,
  });

  return { incident: data ?? null, isLoading };
}

// ============================================================================
// MUTATION: Create incident with auto service order
// ============================================================================

export function useCreateIncident() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const navigate = useNavigate();

  return useMutation({
    mutationFn: async (input: CreateIncidentInput) => {
      const dealershipId = profile?.dealership_id;
      if (!dealershipId || !profile?.id) throw new Error('Nu sunteți autentificat');

      // a) Call RPC — creates incident + service order + updates car + logs activity atomically
      const { data, error } = await supabase.rpc('report_test_drive_incident', {
        p_test_drive_id: input.test_drive_id,
        p_description: input.description,
        p_responsible_party: input.responsible_party,
        p_damage_zones: input.damage_zones || null,
      });
      if (error) throw error;

      const result = data as {
        incident_id: string;
        service_order_id: string;
        test_drive_id: string;
      };

      // b+c) Upload photos and documents atomically — partial failures are
      // rolled back from storage to avoid orphans (S1.4).
      await uploadIncidentFilesAtomic({
        incidentId: result.incident_id,
        dealershipId,
        fileType: 'photo',
        files: input.photos || [],
      });
      await uploadIncidentFilesAtomic({
        incidentId: result.incident_id,
        dealershipId,
        fileType: 'document',
        files: input.documents || [],
      });

      // d) If extra insurance fields provided, update incident
      if (
        input.insurance_policy_number ||
        input.insurance_type ||
        input.insurance_company ||
        input.police_report_number
      ) {
        await supabase
          .from('test_drive_incidents')
          .update({
            police_report_number: input.police_report_number || null,
            insurance_policy_number: input.insurance_policy_number || null,
            insurance_type: input.insurance_type || null,
            insurance_company: input.insurance_company || null,
          })
          .eq('id', result.incident_id);
      }

      return {
        incident: { id: result.incident_id },
        serviceOrder: { id: result.service_order_id },
      };
    },
    onSuccess: ({ serviceOrder }) => {
      toast.success('Incident raportat! Service order creat automat.', {
        action: {
          label: 'Vezi Service Order →',
          onClick: () => navigate(`/service?orderId=${serviceOrder.id}`),
        },
      });

      // Invalidate queries
      queryClient.invalidateQueries({ queryKey: ['test-drive-incident'] });
      queryClient.invalidateQueries({ queryKey: ['test-drive'] });
      queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      queryClient.invalidateQueries({ queryKey: queryKeys.serviceOrders });
      queryClient.invalidateQueries({ queryKey: queryKeys.cars });
      // Activity logged by RPC — just invalidate cache
      queryClient.invalidateQueries({ queryKey: ['test-drive-activity'] });
    },
    onError: (error) => {
      toast.error(error.message || 'Eroare la raportarea incidentului.');
    },
  });
}

// ============================================================================
// MUTATION: Update incident fields
// ============================================================================

export function useUpdateIncident() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async (input: UpdateIncidentInput) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID required');
      const { id, ...updates } = input;

      // Defense-in-depth alongside RLS — never rely solely on policy enforcement.
      const { error } = await supabase
        .from('test_drive_incidents')
        .update(updates)
        .eq('id', id)
        .eq('dealership_id', profile.dealership_id);

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Incident actualizat');
      queryClient.invalidateQueries({ queryKey: ['test-drive-incident'] });
    },
    onError: (error) => {
      toast.error(error.message || 'Eroare la actualizarea incidentului.');
    },
  });
}

// ============================================================================
// MUTATION: Upload incident file
// ============================================================================

export function useUploadIncidentFile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      incidentId,
      dealershipId,
      file,
      fileType,
    }: {
      incidentId: string;
      dealershipId: string;
      file: File;
      fileType: 'photo' | 'document';
    }) => {
      await uploadIncidentFilesAtomic({
        incidentId,
        dealershipId,
        fileType,
        files: [file],
      });
    },
    onSuccess: () => {
      toast.success('Fișier încărcat');
      queryClient.invalidateQueries({ queryKey: ['test-drive-incident'] });
    },
    onError: () => {
      toast.error('Eroare la încărcarea fișierului');
    },
  });
}

// ============================================================================
// MUTATION: Delete incident file
// ============================================================================

export function useDeleteIncidentFile() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();

  return useMutation({
    mutationFn: async ({ attachmentId, fileUrl }: { attachmentId: string; fileUrl: string }) => {
      if (!profile?.dealership_id) throw new Error('Dealership ID required');
      // Delete DB record first (single source of truth) — only purge storage
      // if the DB delete actually matched the row. Avoids the prior race where
      // the DB row vanished but storage cleanup later failed silently and left
      // an orphan that no UI can ever surface.
      // Defense-in-depth: scope by dealership_id alongside RLS.
      const { error: delErr, count } = await supabase
        .from('incident_attachments')
        .delete({ count: 'exact' })
        .eq('id', attachmentId)
        .eq('dealership_id', profile.dealership_id);
      if (delErr) throw delErr;
      if (count === 0) throw new Error('Fișierul nu a fost șters.');

      // Resolve storage path (may be a full URL or just a path)
      let storagePath = fileUrl;
      if (fileUrl.startsWith('http')) {
        try {
          const url = new URL(fileUrl);
          const marker = '/object/public/incident-files/';
          const signedMarker = '/object/sign/incident-files/';
          const idx =
            url.pathname.indexOf(marker) !== -1
              ? url.pathname.indexOf(marker) + marker.length
              : url.pathname.indexOf(signedMarker) !== -1
                ? url.pathname.indexOf(signedMarker) + signedMarker.length
                : -1;
          if (idx > 0) storagePath = decodeURIComponent(url.pathname.slice(idx));
        } catch {
          // malformed URL — drop storage cleanup
          return;
        }
      }

      const { error: storageErr } = await supabase.storage
        .from('incident-files')
        .remove([storagePath]);
      if (storageErr) {
        // DB row already gone — log loudly so we can reconcile orphans
        console.error('Incident storage cleanup failed', storageErr, { storagePath });
      }
    },
    onSuccess: () => {
      toast.success('Fișier șters');
      queryClient.invalidateQueries({ queryKey: ['test-drive-incident'] });
    },
    onError: () => {
      toast.error('Eroare la ștergerea fișierului');
    },
  });
}
