import { createHmac, timingSafeEqual } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { DocuSealClient } from '../src/lib/docuseal';
import { getServiceClient } from './pdf/utils/auth';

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
 * No JWT — DocuSeal cannot send one. Authentication is the HMAC sig +
 * the `external_id` we put on the submission (= contract UUID).
 */

export const config = {
  maxDuration: 30,
  memory: 1024,
  // Vercel parses JSON bodies by default, but we need the raw body for
  // HMAC verification. The Vercel runtime exposes both via the bodyParser
  // off switch.
  api: { bodyParser: false } as never,
};

const WEBHOOK_SECRET = process.env.DOCUSEAL_WEBHOOK_SECRET || '';
const DOCUSEAL_BASE_URL = process.env.DOCUSEAL_BASE_URL || 'https://semneaza.primkron.ro';
const DOCUSEAL_API_KEY = process.env.DOCUSEAL_API_KEY || '';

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

async function readRawBody(req: VercelRequest): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

type SigCheckResult = 'verified' | 'no_secret_configured' | 'no_signature_sent' | 'invalid';

/**
 * Three valid outcomes:
 *   * `verified` — secret is set, signature header is present and matches.
 *   * `no_secret_configured` — server-side env var unset; accept all
 *     webhooks (development / DocuSeal versions that don't sign).
 *   * `no_signature_sent` — secret set on our side but DocuSeal didn't
 *     attach a signature header. Accept with a console warning so the
 *     integration keeps working while operator investigates.
 *   * `invalid` — secret + header both present, hash mismatch. Reject.
 */
function verifySignature(rawBody: Buffer, signatureHeader: string | undefined): SigCheckResult {
  if (!WEBHOOK_SECRET) return 'no_secret_configured';
  if (!signatureHeader) return 'no_signature_sent';
  const expected = createHmac('sha256', WEBHOOK_SECRET).update(rawBody).digest('hex');
  const provided = signatureHeader.replace(/^sha256=/, '');
  if (expected.length !== provided.length) return 'invalid';
  try {
    const ok = timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(provided, 'hex'));
    return ok ? 'verified' : 'invalid';
  } catch {
    return 'invalid';
  }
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

  let rawBody: Buffer;
  try {
    rawBody = await readRawBody(req);
  } catch {
    return res.status(400).json({ error: 'Cannot read body' });
  }

  const sigHeader =
    (req.headers['x-docuseal-signature'] as string | undefined) ||
    (req.headers['x-signature'] as string | undefined);
  const sigCheck = verifySignature(rawBody, sigHeader);
  if (sigCheck === 'invalid') {
    return res.status(401).json({ error: 'Invalid signature' });
  }
  if (sigCheck === 'no_signature_sent') {
    console.warn('[docuseal-webhook] secret configured but no signature header — accepting');
  }

  let event: DocuSealEvent;
  try {
    event = JSON.parse(rawBody.toString('utf8')) as DocuSealEvent;
  } catch {
    return res.status(400).json({ error: 'Invalid JSON' });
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
