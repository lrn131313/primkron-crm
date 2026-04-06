import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

interface ServerPdfInput {
  entityType: 'contract' | 'sale' | 'car_share';
  entityId: string;
  documentType: string;
  preview?: boolean;
}

interface ServerPdfResponse {
  pdfUrl: string;
  signedUrl: string;
  fileName: string;
}

async function callServerPdf(input: ServerPdfInput): Promise<ServerPdfResponse | Blob> {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw new Error(`Eroare de autentificare: ${sessionError.message}`);
  if (!session?.access_token) throw new Error('Nu ești autentificat.');

  const response = await fetch('/api/generate-pdf', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({ error: 'Eroare necunoscută' }));
    throw new Error(body.error || `HTTP ${response.status}`);
  }

  // Check content-type to decide blob vs JSON
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/pdf')) {
    return response.blob();
  }

  return response.json();
}

export function useServerPdfGenerate() {
  return useMutation({
    mutationFn: async (input: ServerPdfInput) => {
      // Open tab synchronously to avoid popup blocker
      const newTab = window.open('about:blank', '_blank');

      try {
        const result = await callServerPdf(input);

        if (result instanceof Blob) {
          const url = URL.createObjectURL(result);
          if (newTab) {
            newTab.location.href = url;
          } else {
            // Fallback: download if popup blocked
            const a = document.createElement('a');
            a.href = url;
            a.download = 'document.pdf';
            a.click();
          }
          setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
          return { pdfUrl: '', signedUrl: url, fileName: '' };
        }

        if (newTab) {
          newTab.location.href = result.signedUrl;
        } else {
          window.location.href = result.signedUrl;
        }
        return result;
      } catch (error) {
        if (newTab) newTab.close();
        throw error;
      }
    },
    onSuccess: () => toast.success('PDF generat cu succes!'),
    onError: (error: Error) => toast.error(error.message || 'Eroare la generarea PDF-ului.'),
  });
}

export function useServerPdfPreview() {
  return useMutation({
    mutationFn: async (input: Omit<ServerPdfInput, 'preview'>) => {
      const newTab = window.open('about:blank', '_blank');

      try {
        const blob = await callServerPdf({ ...input, preview: true });
        if (!(blob instanceof Blob)) throw new Error('Preview expected blob response');
        const url = URL.createObjectURL(blob);
        if (newTab) {
          newTab.location.href = url;
        } else {
          const a = document.createElement('a');
          a.href = url;
          a.download = 'preview.pdf';
          a.click();
        }
        setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
      } catch (error) {
        if (newTab) newTab.close();
        throw error;
      }
    },
    onError: (error: Error) => toast.error(error.message || 'Eroare la previzualizare.'),
  });
}
