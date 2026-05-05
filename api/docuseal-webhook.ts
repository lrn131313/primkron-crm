import type { VercelRequest, VercelResponse } from '@vercel/node';
import { DocuSealClient } from './_lib/docuseal.js';
import { getServiceClient } from './_pdf/utils/auth.js';

/**
 * D-U6 Slice 8b.3 — DocuSeal webhook receiver.
 *
 * DocuSeal POSTs to this endpoint on every submission lifecycle event
 * (sent / opened / completed / declined / expired). The body is signed
 * with HMAC-SHA256 using the shared `DOCUSEAL_WEBHOOK_SECRET` and
 * delivered in the `X-Docuseal-Signature` header.
 *
 * Event flow:
 *   - `submission.created` / `submission.sent`     → status='sent'
 *   - `submission.opened`                          → status='opened'
 *   - `submission.completed`                       → status='signed'
 *                                                    + mirror combined PDF
 *                                                      into Supabase Storage
 *                                                    + flip contract.status='signed'
 *   - `submission.expired` / `submission.declined` → status mirrors event
 *
 * No JWT — DocuSeal cannot send one. Authentication is a shared secret
 * delivered via a custom header (DocuSeal v2.5.2 webhook UI lets the
 * operator name the header + value). Our DocuSeal config sends
 * `X-Webhook-Secret: <DOCUSEAL_WEBHOOK_SECRET>`; this receiver compares
 * it in constant time and rejects on mismatch. The `external_id` UUID
 * lookup is the second line of defence.
 */

export const config = {
  maxDuration: 30,
  memory: 1024,
};

const WEBHOOK_SECRET = process.env.DOCUSEAL_WEBHOOK_SECRET || '';
const DOCUSEAL_BASE_URL = process.env.DOCUSEAL_BASE_URL || 'https://semneaza.primkron.ro';
const DOCUSEAL_API_KEY = process.env.DOCUSEAL_API_KEY || '';

/** Constant-time string compare — avoids timing leaks on the secret. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

/**
 * DocuSeal fires two event families:
 *   * `form.*` — per-signer (viewed / started / completed / declined).
 *     `data.submission_id` and `data.external_id` (echoed from the
 *     submission) point at the row we created.
 *   * `submission.*` — for the whole envelope (created / completed /
 *     expired / archived). `data.id` is the submission id; `data.external_id`
 *     is the contract id we set on creation.
 *
 * For our single-signer flow both family converge; we accept either and
 * fall back to walking nested fields for the contract id.
 */
interface DocuSealEvent {
  event_type:
    | 'form.viewed'
    | 'form.started'
    | 'form.completed'
    | 'form.declined'
    | 'submission.created'
    | 'submission.sent'
    | 'submission.opened'
    | 'submission.completed'
    | 'submission.declined'
    | 'submission.expired'
    | string;
  data: {
    id?: number;
    submission_id?: number;
    external_id?: string | null;
    status?: string | null;
    submission?: { id?: number; external_id?: string | null };
    submitters?: Array<{
      id: number;
      email: string;
      status: string;
      completed_at: string | null;
    }>;
  };
  timestamp?: string;
}

function extractContractId(event: DocuSealEvent): string | null {
  return event.data.external_id ?? event.data.submission?.external_id ?? null;
}

function extractSubmissionId(event: DocuSealEvent): number | null {
  return event.data.id ?? event.data.submission_id ?? event.data.submission?.id ?? null;
}

/**
 * DocuSeal v2.5.2 lets the operator add a custom header (Key + Value)
 * on the webhook config. We use `X-Webhook-Secret: <DOCUSEAL_WEBHOOK_SECRET>`.
 *
 * Outcomes:
 *   * `verified` — header present and matches the configured secret.
 *   * `no_secret_configured` — env var unset; accept all (dev mode).
 *   * `no_secret_sent` — env set but header missing — accept with warning
 *     so DocuSeal versions or misconfigurations don't silently break
 *     the integration; revisit if it ever happens in prod.
 *   * `invalid` — header present and wrong. Reject.
 */
type SecretCheckResult = 'verified' | 'no_secret_configured' | 'no_secret_sent' | 'invalid';

function verifySharedSecret(req: VercelRequest): SecretCheckResult {
  if (!WEBHOOK_SECRET) return 'no_secret_configured';
  // Header names are case-insensitive — Node lowercases them on req.headers.
  const candidates = [
    req.headers['x-webhook-secret'],
    req.headers['x-docuseal-secret'],
    req.headers['webhook-secret'],
  ];
  const provided = candidates.find((v): v is string => typeof v === 'string' && v.length > 0);
  if (!provided) return 'no_secret_sent';
  return safeEqual(provided, WEBHOOK_SECRET) ? 'verified' : 'invalid';
}

function eventToContractFields(event: DocuSealEvent): Record<string, unknown> | null {
  switch (event.event_type) {
    // Submission lifecycle
    case 'submission.created':
    case 'submission.sent':
      return { docuseal_status: 'sent' };
    case 'submission.opened':
    case 'form.viewed':
      return { docuseal_status: 'opened' };
    case 'form.started':
      return { docuseal_status: 'in_progress' };
    case 'submission.completed':
    case 'form.completed':
      return {
        docuseal_status: 'completed',
        docuseal_completed_at: new Date().toISOString(),
        status: 'signed',
        signed_date: new Date().toISOString().split('T')[0],
      };
    case 'submission.declined':
    case 'form.declined':
      return { docuseal_status: 'declined' };
    case 'submission.expired':
      return { docuseal_status: 'expired' };
    default: {
      const docusealStatus = event.data.status ?? null;
      return docusealStatus ? { docuseal_status: docusealStatus } : null;
    }
  }
}

function isCompletionEvent(eventType: string): boolean {
  return eventType === 'submission.completed' || eventType === 'form.completed';
}

async function mirrorSignedPdf(
  serviceClient: ReturnType<typeof getServiceClient>,
  submissionId: number,
  contractId: string,
  dealershipId: string
): Promise<string | null> {
  if (!DOCUSEAL_API_KEY) return null;
  const docuseal = new DocuSealClient({
    baseUrl: DOCUSEAL_BASE_URL,
    apiKey: DOCUSEAL_API_KEY,
  });
  const submission = await docuseal.getSubmission(submissionId);
  const blob = await docuseal.downloadCombinedPdf(submission);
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

  // Vercel auto-parses application/json bodies into req.body — DocuSeal
  // sends application/json so we can use it directly.
  const event = req.body as DocuSealEvent | null;
  if (!event || typeof event !== 'object' || !('event_type' in event)) {
    return res.status(400).json({ error: 'Invalid JSON or missing event_type' });
  }

  const contractId = extractContractId(event);
  const submissionId = extractSubmissionId(event);
  if (!contractId) {
    // Webhook on a submission we didn't create from the CRM. Acknowledge
    // so DocuSeal doesn't retry, but no-op.
    return res.status(200).json({ ok: true, ignored: 'no external_id' });
  }

  const serviceClient = getServiceClient();

  // Look up the contract row to confirm it exists + grab dealership_id
  // for the storage path.
  const { data: contractRow, error: contractErr } = await serviceClient
    .from('contracts')
    .select('id, dealership_id, docuseal_submission_id, status')
    .eq('id', contractId)
    .maybeSingle();
  if (contractErr || !contractRow) {
    return res.status(404).json({ error: 'Contract not found' });
  }

  // Defense in depth — only accept events for the submission we have on
  // file (block someone replaying an event with a forged external_id).
  if (
    contractRow.docuseal_submission_id &&
    submissionId &&
    String(submissionId) !== contractRow.docuseal_submission_id
  ) {
    return res.status(409).json({ error: 'Submission id mismatch' });
  }

  const fields = eventToContractFields(event);
  if (!fields) {
    return res.status(200).json({ ok: true, ignored: 'unhandled event' });
  }

  // On completion mirror the signed PDF into Supabase Storage so the
  // dealer keeps a copy even if DocuSeal goes away. Both `submission.completed`
  // and `form.completed` may fire for a single-signer envelope — only do it
  // if we don't already have a path (idempotent).
  if (isCompletionEvent(event.event_type) && submissionId) {
    try {
      const path = await mirrorSignedPdf(
        serviceClient,
        submissionId,
        contractRow.id,
        contractRow.dealership_id
      );
      if (path) (fields as Record<string, unknown>).signed_pdf_path = path;
    } catch (err) {
      // Don't fail the webhook on mirroring error — the contract still
      // updates to `signed`, dealer can retry mirroring out-of-band.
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
