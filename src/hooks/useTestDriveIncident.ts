import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { queryKeys } from '@/lib/queryKeys';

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

      // b) Upload photos (client-side — involves Storage)
      const photos = input.photos || [];
      for (const photo of photos) {
        const ext = photo.name.includes('.') ? `.${photo.name.split('.').pop()}` : '';
        const storagePath = `${dealershipId}/${result.incident_id}/photos/${crypto.randomUUID()}${ext}`;

        const { error: uploadErr } = await supabase.storage
          .from('incident-files')
          .upload(storagePath, photo);
        if (uploadErr) throw uploadErr;

        const { error: attErr } = await supabase.from('incident_attachments').insert({
          incident_id: result.incident_id,
          dealership_id: dealershipId,
          file_type: 'photo',
          file_name: photo.name,
          file_url: storagePath,
          file_size: photo.size,
        });
        if (attErr) throw attErr;
      }

      // c) Upload documents (client-side — involves Storage)
      const documents = input.documents || [];
      for (const doc of documents) {
        const ext = doc.name.includes('.') ? `.${doc.name.split('.').pop()}` : '';
        const storagePath = `${dealershipId}/${result.incident_id}/documents/${crypto.randomUUID()}${ext}`;

        const { error: uploadErr } = await supabase.storage
          .from('incident-files')
          .upload(storagePath, doc);
        if (uploadErr) throw uploadErr;

        const { error: attErr } = await supabase.from('incident_attachments').insert({
          incident_id: result.incident_id,
          dealership_id: dealershipId,
          file_type: 'document',
          file_name: doc.name,
          file_url: storagePath,
          file_size: doc.size,
        });
        if (attErr) throw attErr;
      }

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

  return useMutation({
    mutationFn: async (input: UpdateIncidentInput) => {
      const { id, ...updates } = input;

      const { error } = await supabase.from('test_drive_incidents').update(updates).eq('id', id);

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
      const ext = file.name.includes('.') ? `.${file.name.split('.').pop()}` : '';
      const storagePath = `${dealershipId}/${incidentId}/${fileType}s/${crypto.randomUUID()}${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from('incident-files')
        .upload(storagePath, file);
      if (uploadErr) throw uploadErr;

      const { error: dbErr } = await supabase.from('incident_attachments').insert({
        incident_id: incidentId,
        dealership_id: dealershipId,
        file_type: fileType,
        file_name: file.name,
        file_url: storagePath,
        file_size: file.size,
      });
      if (dbErr) throw dbErr;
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

  return useMutation({
    mutationFn: async ({ attachmentId, fileUrl }: { attachmentId: string; fileUrl: string }) => {
      // Delete DB record
      const { error } = await supabase.from('incident_attachments').delete().eq('id', attachmentId);
      if (error) throw error;

      // fileUrl may be a storage path or a full URL — handle both
      try {
        let storagePath = fileUrl;
        if (fileUrl.startsWith('http')) {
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
        }
        await supabase.storage.from('incident-files').remove([storagePath]);
      } catch {
        // Best-effort storage cleanup — DB record is already deleted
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
