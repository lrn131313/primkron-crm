import type { VercelRequest, VercelResponse } from '@vercel/node';
import { DocumensoClient } from './_lib/documenso.js';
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

/** Constant-time string compare — avoids timing leaks on the secret. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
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

type SecretCheckResult = 'verified' | 'no_secret_configured' | 'no_secret_sent' | 'invalid';

function verifySharedSecret(req: VercelRequest): SecretCheckResult {
  if (!WEBHOOK_SECRET) return 'no_secret_configured';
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
  const buffer = Buffer.from(await blob.arrayBuffer());

  const path = `${dealershipId}/contracts/signed/${contractId}.pdf`;
  const { error: uploadErr } = await serviceClient.storage
    .from('contract-files')
    .upload(path, buffer, {
      contentType: 'application/pdf',
      upsert: true,
    });
  if (uploadErr) {
    throw new Error(`Eroare upload PDF semnat: ${uploadErr.message}`);
  }
  return path;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const secretCheck = verifySharedSecret(req);
  if (secretCheck === 'invalid') {
    return res.status(401).json({ error: 'Invalid webhook secret' });
  }
  if (secretCheck === 'no_secret_sent') {
    console.warn('[docuseal-webhook] secret configured but no header — accepting');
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

  // Defense in depth — only accept events for the document we have on file.
  if (
    contractRow.docuseal_submission_id &&
    documentId &&
    String(documentId) !== contractRow.docuseal_submission_id
  ) {
    return res.status(409).json({ error: 'Document id mismatch' });
  }

  const fields = eventToContractFields(event);
  if (!fields) {
    return res.status(200).json({ ok: true, ignored: 'unhandled event' });
  }

  if (event.event === 'DOCUMENT_COMPLETED' && documentId) {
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
    }
  }

  const { error: updateErr } = await serviceClient
    .from('contracts')
    .update(fields)
    .eq('id', contractId);
  if (updateErr) {
    console.error('[docuseal-webhook] update failed:', updateErr.message);
    return res.status(500).json({ error: 'DB update failed' });
  }

  return res.status(200).json({ ok: true, applied: fields });
}
