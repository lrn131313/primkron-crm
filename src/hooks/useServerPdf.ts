import { useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';

/**
 * Cât ține legătura către un PDF de document — 10 minute.
 *
 * Scris de două ori, aici și în `api/_pdf/utils/signedUrl.ts`, fiindcă
 * funcțiile din `api/` nu au voie să importe din `src/` (fiecare import ar
 * umfla funcția Vercel, iar planul are limită de 12). Ce le ține la fel e
 * testul `api/_pdf/__tests__/durataLegaturiiSemnate.test.ts`, care citește
 * ambele fișiere și cade dacă cifrele se despart.
 */
const CONTRACT_PDF_SIGNED_URL_TTL_SECONDS = 600;

interface ServerPdfInput {
  // 'sale' was removed alongside the legacy sale proces_verbal PDF — the
  // sale PV is now a `pvr` contract document created via /documente/nou.
  entityType: 'contract' | 'car_share' | 'invoice';
  entityId: string;
  documentType: string;
  /**
   * Skip the popup-blocker tab dance and just generate the PDF in the
   * background. Used at document-create time where the user is about to
   * navigate to the detail page anyway — auto-opening the PDF in a new
   * tab while ALSO redirecting them is jarring (two surfaces fighting
   * for focus).
   */
  silent?: boolean;
}

interface ServerPdfResponse {
  pdfUrl: string;
  signedUrl: string;
  fileName: string;
}

async function callServerPdf(input: ServerPdfInput): Promise<ServerPdfResponse | Blob> {
  const {
    data: { session },
    error: sessionError,
  } = await supabase.auth.getSession();
  if (sessionError) throw new Error(`Eroare de autentificare: ${sessionError.message}`);
  if (!session?.access_token) throw new Error('Nu ești autentificat.');

  const response = await fetch('/api/generate-pdf', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  if (!response.ok) {
    // Non-JSON error bodies (e.g. vite dev's HTML 404 — /api only exists on
    // Vercel) fall through to the status-code message instead of the useless
    // „Eroare necunoscută".
    const body = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Serviciul PDF a răspuns cu HTTP ${response.status}.`);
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
      // Silent mode: just generate the PDF and return the signed URL — no
      // tab, no redirect. Used at create time where the form caller
      // navigates the user to the document detail page on its own.
      if (input.silent) {
        const result = await callServerPdf(input);
        if (result instanceof Blob) {
          const url = URL.createObjectURL(result);
          setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
          return { pdfUrl: '', signedUrl: url, fileName: '' };
        }
        return result;
      }

      // Default: open tab synchronously to avoid popup blocker, then fill
      // it once the PDF is ready.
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
    onSuccess: (_data, variables) => {
      // Silent mode is fire-and-forget at create time — no toast, the
      // form save toast is enough. The standalone "Generate PDF" actions
      // still get the confirmation toast.
      if (!variables.silent) toast.success('PDF generat cu succes!');
    },
    onError: (error: Error) => aratEroarea(error, 'Eroare la generarea PDF-ului.'),
  });
}

// useServerPdfPreview („Previzualizare Rapidă") was removed 2026-07-02 — its
// only live consumer was the document detail page's Acțiuni menu, trimmed to
// Șterge-only; the editor's own „Previzualizare" dialog covers the need. The
// API's `preview: true` branch still exists for potential future callers.

/**
 * Open / download a contract's generated PDF — the ONE shared consumer-side
 * flow for `contracts.pdf_url`, which stores a storage PATH into the private
 * `contract-files` bucket (NOT a URL — never feed it to window.open/href
 * directly; the browser would resolve it against the SPA origin → 404).
 *
 * Canonical path: mint a short-lived signed URL (Storage RLS scopes reads to
 * the dealer's own folder). The tab is opened SYNCHRONOUSLY before the network
 * round-trip — Safari/strict popup blockers void the user-gesture window after
 * an await, so a post-await window.open would silently return null (same
 * "tab dance" useServerPdfGenerate does). If the popup is still blocked, we
 * navigate the current tab: with Content-Disposition attachment that triggers
 * the download without unloading the SPA.
 *
 * Fallback: no pdf_url (contracts marked generated before PDF-at-mark existed)
 * or a stale path (object swept) → regenerate on demand via
 * useServerPdfGenerate (for status draft/generated the API re-persists
 * pdf_url, so the next download is instant).
 */
export function useContractPdfDownload() {
  const generate = useServerPdfGenerate();

  return useMutation({
    mutationFn: async ({
      contract,
      disposition = 'attachment',
    }: {
      contract: { id: string; document_type: string; pdf_url: string | null };
      /** attachment = save dialog („Descarcă"); inline = view in tab („Vezi"). */
      disposition?: 'attachment' | 'inline';
    }) => {
      if (contract.pdf_url) {
        const newTab = window.open('about:blank', '_blank');
        const { data, error } = await supabase.storage
          .from('contract-files')
          .createSignedUrl(contract.pdf_url, CONTRACT_PDF_SIGNED_URL_TTL_SECONDS, {
            download: disposition === 'attachment',
          });
        if (!error && data?.signedUrl) {
          if (newTab) {
            newTab.location.href = data.signedUrl;
          } else if (disposition === 'attachment') {
            // Popup blocked → same-tab navigation; the attachment
            // disposition downloads without leaving the page.
            window.location.href = data.signedUrl;
          } else {
            const a = document.createElement('a');
            a.href = data.signedUrl;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.click();
          }
          return;
        }
        // Stale path (object swept by an older cleanup) → regenerate below.
        newTab?.close();
      }
      await generate.mutateAsync({
        entityType: 'contract',
        entityId: contract.id,
        documentType: contract.document_type,
      });
    },
    // Errors from the generate fallback already toast via its own onError;
    // signed-URL failures fall through to the fallback, so no extra handler.
  });
}
