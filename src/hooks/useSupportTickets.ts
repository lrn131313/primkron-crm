import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { aratEroarea } from '@/lib/aratEroarea';
import { validateFileMagicBytes } from '@/lib/fileValidation';
import { queryKeys } from '@/lib/queryKeys';
import type { SupportCategory } from '@/lib/supportLabels';

export interface SupportAttachmentMeta {
  path: string;
  name: string;
  size: number;
  mime: string;
}

export interface SupportTicketRow {
  id: string;
  subject: string;
  category: string;
  message: string;
  status: string;
  attachments: SupportAttachmentMeta[];
  created_at: string;
  resolved_at: string | null;
}

// Extension is derived from the VALIDATED MIME, never from the user-supplied
// filename — a crafted name like `x.png/../evil` would otherwise inject slashes
// into the storage object key. ALLOWED_MIME is the key set so the two never drift.
const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};
const ALLOWED_MIME = Object.keys(EXT_BY_MIME);
const MAX_SIZE = 5 * 1024 * 1024;

/**
 * Dealer-side support tickets. RLS already scopes SELECT to the current user, but
 * we also filter `created_by` client-side (belt-and-suspenders / explicit intent).
 * Submission uploads images to the private `support-attachments` bucket FIRST, then
 * calls the cooldown-guarded RPC; if the RPC fails (cooldown, validation), the just-
 * uploaded files are removed so we don't orphan storage. Errors surface verbatim.
 */
export function useSupportTickets() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const myTickets = useQuery({
    queryKey: queryKeys.supportMyTickets,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('support_tickets')
        .select('id, subject, category, message, status, attachments, created_at, resolved_at')
        .eq('created_by', profile?.id ?? '')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []).map((r) => ({
        ...r,
        // `attachments` is a jsonb column typed as the generic `Json`; we control its
        // write shape via submit_support_ticket, so narrow it to the concrete meta type.
        attachments: (r.attachments ?? []) as unknown as SupportAttachmentMeta[],
      })) as SupportTicketRow[];
    },
    enabled: !!profile?.id,
    staleTime: 30_000,
  });

  const submit = useMutation({
    mutationFn: async ({
      subject,
      category,
      message,
      files,
    }: {
      subject: string;
      category: SupportCategory;
      message: string;
      files: File[];
    }) => {
      if (!profile?.dealership_id) throw new Error('Contul nu este asociat unui dealership.');

      const uploaded: SupportAttachmentMeta[] = [];
      try {
        for (const file of files) {
          if (!ALLOWED_MIME.includes(file.type)) {
            throw new Error(`${file.name}: tip de imagine neacceptat.`);
          }
          if (file.size > MAX_SIZE) throw new Error(`${file.name}: depășește 5MB.`);
          const ok = await validateFileMagicBytes(file);
          if (!ok) throw new Error(`${file.name}: conținutul nu corespunde tipului declarat.`);

          const ext = EXT_BY_MIME[file.type] ?? 'bin';
          const path = `${profile.dealership_id}/${crypto.randomUUID()}.${ext}`;
          const { error: upErr } = await supabase.storage
            .from('support-attachments')
            .upload(path, file);
          if (upErr) throw upErr;
          uploaded.push({ path, name: file.name, size: file.size, mime: file.type });
        }

        const { data, error } = await supabase.rpc('submit_support_ticket', {
          p_subject: subject,
          p_category: category,
          p_message: message,
          // Supabase's generated `Json` type uses an index signature that the concrete
          // SupportAttachmentMeta interface doesn't structurally satisfy; the values are
          // all JSON-safe primitives, so the cast is sound.
          p_attachments: uploaded as unknown as Json,
        });
        if (error) throw error;
        return data as string;
      } catch (e) {
        // Best-effort orphan cleanup for whatever we uploaded before the failure.
        if (uploaded.length > 0) {
          await supabase.storage
            .from('support-attachments')
            .remove(uploaded.map((u) => u.path))
            .catch(() => {});
        }
        throw e;
      }
    },
    onSuccess: () => {
      toast.success('Mesajul a fost trimis. Îți răspundem cât mai curând.');
      queryClient.invalidateQueries({ queryKey: queryKeys.supportMyTickets });
    },
    onError: (e: unknown) => {
      aratEroarea(e, 'Nu s-a putut trimite mesajul.');
    },
  });

  return { myTickets, submit };
}
