import { createHash, timingSafeEqual } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { DocumensoClient } from './_lib/documenso.js';
import { convertToPdfA } from './_lib/pdfA.js';
import { getServiceClient } from './_pdf/utils/auth.js';

/**
 * D-U6 Slice 8b.3 — Documenso webhook receiver.
 *
 * Endpoint name kept as `docuseal-webhook` for URL stability — the
 * provider was swapped 2026-05-07 (DocuSeal community edition gates
 * the document API behind Pro). Documenso is now the source of truth.
 *
 * Documenso POSTs JSON bodies of the shape:
 *   {
 *     "event": "DOCUMENT_SIGNED" | "DOCUMENT_COMPLETED" | …,
 *     "payload": { id, externalId, status, recipients, … },
 *     "createdAt": "ISO timestamp",
 *     "webhookEndpoint": "url"
 *   }
 *
 * Authentication: Documenso sends the configured webhook secret in
 * `X-Documenso-Secret` (constant-time compare). The payload's
 * `externalId` is the contract UUID we set on creation — second line
 * of defence against replay attacks.
 *
 * Event flow:
 *   - DOCUMENT_CREATED / DOCUMENT_SENT  → docuseal_status='sent'
 *   - DOCUMENT_OPENED                   → docuseal_status='opened'
 *   - DOCUMENT_SIGNED (per-recipient)   → docuseal_status='in_progress'
 *   - DOCUMENT_COMPLETED                → status='signed'
 *                                         + mirror signed PDF to Storage
 *   - DOCUMENT_REJECTED                 → docuseal_status='declined'
 *   - DOCUMENT_CANCELLED                → docuseal_status='cancelled'
 */

export const config = {
  maxDuration: 30,
  memory: 1024,
};

const WEBHOOK_SECRET = process.env.DOCUMENSO_WEBHOOK_SECRET || '';
const DOCUMENSO_BASE_URL = process.env.DOCUMENSO_BASE_URL || 'https://semneaza.primkron.ro';
const DOCUMENSO_API_KEY = process.env.DOCUMENSO_API_KEY || '';

/**
 * Constant-time string compare via SHA-256 digests — avoids both timing
 * leaks AND the secret-length leak that a length-prefixed compare would
 * expose. `timingSafeEqual` requires same-length buffers, which the
 * digest pair guarantees regardless of the inputs. (DOC-S9 fix.)
 */
function safeEqual(a: string, b: string): boolean {
  const hashA = createHash('sha256').update(a).digest();
  const hashB = createHash('sha256').update(b).digest();
  return timingSafeEqual(hashA, hashB);
}

interface DocumensoWebhookEvent {
  event: string;
  payload: {
    id?: number;
    externalId?: string | null;
    status?: string | null;
    recipients?: Array<{ id: number; signingStatus?: string }>;
  };
  createdAt?: string;
  webhookEndpoint?: string;
}

type SecretCheckResult = 'verified' | 'no_secret_sent' | 'invalid';

function verifySharedSecret(req: VercelRequest): SecretCheckResult {
  const candidates = [req.headers['x-documenso-secret'], req.headers['x-webhook-secret']];
  const provided = candidates.find((v): v is string => typeof v === 'string' && v.length > 0);
  if (!provided) return 'no_secret_sent';
  return safeEqual(provided, WEBHOOK_SECRET) ? 'verified' : 'invalid';
}

function eventToContractFields(event: DocumensoWebhookEvent): Record<string, unknown> | null {
  switch (event.event) {
    case 'DOCUMENT_CREATED':
    case 'DOCUMENT_SENT':
      return { docuseal_status: 'sent' };
    case 'DOCUMENT_OPENED':
      return { docuseal_status: 'opened' };
    case 'DOCUMENT_SIGNED':
      // Per-recipient signed event. With a single signer this is also
      // effectively complete, but we wait for DOCUMENT_COMPLETED to flip
      // the contract status — keeps the state machine clean.
      return { docuseal_status: 'in_progress' };
    case 'DOCUMENT_COMPLETED':
      return {
        docuseal_status: 'completed',
        docuseal_completed_at: new Date().toISOString(),
        status: 'signed',
        signed_date: new Date().toISOString().split('T')[0],
      };
    case 'DOCUMENT_REJECTED':
      return { docuseal_status: 'declined' };
    case 'DOCUMENT_CANCELLED':
      return { docuseal_status: 'cancelled' };
    default:
      return null;
  }
}

async function mirrorSignedPdf(
  serviceClient: ReturnType<typeof getServiceClient>,
  documentId: number,
  contractId: string,
  dealershipId: string
): Promise<string | null> {
  if (!DOCUMENSO_API_KEY) return null;
  const documenso = new DocumensoClient({
    baseUrl: DOCUMENSO_BASE_URL,
    apiKey: DOCUMENSO_API_KEY,
  });
  const blob = await documenso.downloadPdf(documentId, 'signed');
  const signedBytes = new Uint8Array(await blob.arrayBuffer());

  // Slice 9 — PDF/A-2b finalize. The signed PDF coming back from
  // Documenso is what gets archived for the next 10 years (HG 1080/2003,
  // ANAF audits). Wrap it in a PDF/A-2b shell so font/color rendering is
  // deterministic regardless of which reader opens it years from now.
  //
  // Conservative on failure: if conversion throws (corrupt input,
  // pdf-lib parse error), we log + fall back to the original signed
  // PDF. The webhook still completes successfully because shipping a
  // non-PDF/A signed contract is strictly better than blocking the
  // user's signing flow on an archival nicety.
  let archiveBytes: Uint8Array = signedBytes;
  try {
    archiveBytes = await convertToPdfA(signedBytes, {
      title: `Contract ${contractId}`,
      documentId: contractId,
    });
  } catch (err) {
    console.error('[docuseal-webhook] PDF/A conversion failed, archiving plain signed PDF:', err);
  }

  const path = `${dealershipId}/contracts/signed/${contractId}.pdf`;
  const { error: uploadErr } = await serviceClient.storage
    .from('contract-files')
    .upload(path, archiveBytes, {
      contentType: 'application/pdf',
      upsert: true,
    });
  if (uploadErr) {
    throw new Error(`Eroare upload PDF semnat: ${uploadErr.message}`);
  }
  return path;
}

/**
 * Events that ONLY adjust `docuseal_status` for an in-flight document.
 * Allowed before we persist `docuseal_submission_id` because Documenso
 * may fire DOCUMENT_SENT before our submit handler's final UPDATE lands.
 */
const PRE_SUBMISSION_EVENTS = new Set(['DOCUMENT_CREATED', 'DOCUMENT_SENT']);

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // DOC-S1 — fail-closed when the secret is missing. The handler used
  // to log-and-accept on `no_secret_sent`, which let any internet caller
  // who guessed a contract UUID forge events. Any operating Documenso
  // deployment will send the secret; a missing header is an attack.
  if (!WEBHOOK_SECRET) {
    console.error('[docuseal-webhook] DOCUMENSO_WEBHOOK_SECRET not configured');
    return res.status(500).json({ error: 'Webhook secret not configured on server' });
  }
  const secretCheck = verifySharedSecret(req);
  if (secretCheck !== 'verified') {
    return res.status(401).json({ error: 'Webhook authentication failed' });
  }

  const event = req.body as DocumensoWebhookEvent | null;
  if (!event || typeof event !== 'object' || !('event' in event)) {
    return res.status(400).json({ error: 'Invalid JSON or missing event' });
  }

  const contractId = event.payload?.externalId ?? null;
  const documentId = event.payload?.id ?? null;
  if (!contractId) {
    // Document created outside the CRM (e.g., via the Documenso UI).
    // Acknowledge so Documenso doesn't retry, but no-op.
    return res.status(200).json({ ok: true, ignored: 'no externalId' });
  }

  const serviceClient = getServiceClient();

  const { data: contractRow, error: contractErr } = await serviceClient
    .from('contracts')
    .select('id, dealership_id, docuseal_submission_id, status')
    .eq('id', contractId)
    .maybeSingle();
  if (contractErr || !contractRow) {
    return res.status(404).json({ error: 'Contract not found' });
  }

  // DOC-S2 — strict document binding.
  // - submission_id present → require exact equality with payload.id.
  // - submission_id null    → only the early lifecycle events
  //   (DOCUMENT_CREATED / DOCUMENT_SENT) are accepted, since the submit
  //   handler races to write the id after triggering distribute. Any
  //   event that mutates contract.status (signed/cancelled/rejected)
  //   requires the contract to have been registered through us first —
  //   blocks externalId forgery against draft/generated contracts.
  if (contractRow.docuseal_submission_id) {
    if (!documentId || String(documentId) !== contractRow.docuseal_submission_id) {
      return res.status(409).json({ error: 'Document id mismatch' });
    }
  } else if (!PRE_SUBMISSION_EVENTS.has(event.event)) {
    return res.status(409).json({ error: 'Contract has not been submitted yet' });
  }

  // DOC-S8 — state-machine guard. Once a contract is `signed`, ignore
  // out-of-order events that would regress its docuseal_status (e.g. a
  // delayed DOCUMENT_OPENED arriving after DOCUMENT_COMPLETED). The only
  // event we still process for a signed contract is COMPLETED itself.
  if (contractRow.status === 'signed' && event.event !== 'DOCUMENT_COMPLETED') {
    return res.status(200).json({ ok: true, ignored: 'already signed' });
  }

  // DOC-S38 — DOCUMENT_COMPLETED is only valid when the contract is
  // currently `trimis`. Stale or forged COMPLETED events arriving after
  // the dealer cancelled / reziliated the contract must NOT regress
  // that decision back to `signed`. signed→signed COMPLETED is also
  // ignored here — re-firing is idempotent at the column level but
  // would trigger a redundant PDF re-mirror via mirrorSignedPdf below.
  if (event.event === 'DOCUMENT_COMPLETED' && contractRow.status !== 'trimis') {
    return res.status(200).json({ ok: true, ignored: 'stale_event' });
  }

  const fields = eventToContractFields(event);
  if (!fields) {
    return res.status(200).json({ ok: true, ignored: 'unhandled event' });
  }

  if (event.event === 'DOCUMENT_COMPLETED' && documentId) {
    // DOC-S5 — mirror failure is now fatal. Returning 5xx triggers
    // Documenso's retry logic so we never end up with `status='signed'`
    // and a null `signed_pdf_path`.
    try {
      const path = await mirrorSignedPdf(
        serviceClient,
        documentId,
        contractRow.id,
        contractRow.dealership_id
      );
      if (path) (fields as Record<string, unknown>).signed_pdf_path = path;
    } catch (err) {
      console.error('[docuseal-webhook] mirror failed:', err);
      return res.status(500).json({ error: 'Signed PDF mirror failed — please retry' });
    }
  }

  // DOC-S3 — defense-in-depth tenant guard on the service-role write.
  // contractRow.dealership_id is the row we just verified above; this
  // guards against any future regression that lets an attacker convince
  // the lookup to pick the wrong row.
  const { error: updateErr } = await serviceClient
    .from('contracts')
    .update(fields)
    .eq('id', contractId)
    .eq('dealership_id', contractRow.dealership_id);
  if (updateErr) {
    console.error('[docuseal-webhook] update failed:', updateErr.message);
    return res.status(500).json({ error: 'DB update failed' });
  }

  return res.status(200).json({ ok: true, applied: fields });
}
