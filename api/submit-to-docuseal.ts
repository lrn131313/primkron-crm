import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import { DEFAULT_SIGNATURE_FIELD, DocumensoClient, DocumensoError } from './_lib/documenso.js';
import {
  buildAnchorFields,
  countSignatureAnchors,
  getPdfPageCount,
} from './_lib/signatureAnchors.js';
import { fetchContractData } from './_pdf/data/fetchContractData.js';
import { type PdfRenderChrome, renderHtmlToPdf } from './_pdf/renderer.js';
import { AuthError, authenticateRequest, getServiceClient } from './_pdf/utils/auth.js';
import { buildContractChrome } from './_pdf/utils/footer.js';
import { renderBodyHtmlDocument } from './_pdf/utils/template-engine.js';

/**
 * D-U6 Slice 8b.2 — Send a contract to Documenso for signing.
 *
 * Endpoint name kept as `submit-to-docuseal` for URL stability — the
 * provider was swapped 2026-05-07 (DocuSeal community edition gates
 * programmatic template creation behind Pro). Documenso (AGPLv3,
 * self-hosted) exposes the full lifecycle for free.
 *
 * Flow:
 *   1. Authenticate caller via JWT (RLS enforced).
 *   2. Fetch the contract + customer + dealer data (same path as
 *      generate-pdf — RLS-scoped).
 *   3. Render the PDF using the Handlebars template + Chromium.
 *   4. Upload to Documenso:
 *        a. POST /api/v2/document/create — multipart PDF + payload
 *           (returns numeric documentId).
 *        b. POST /api/v2/document/field/create-many — place a single
 *           signature field on the last page bottom-right.
 *        c. POST /api/v2/document/distribute — send signing email.
 *   5. Persist `docuseal_template_id`/`docuseal_submission_id`
 *      (legacy column names, both now hold Documenso identifiers),
 *      `docuseal_status='sent'`, flip contract `status='trimis'` and
 *      stamp `docuseal_sent_at`.
 *
 * Idempotency: if `docuseal_submission_id` is already set we
 * short-circuit and return the existing document state so the UI can
 * fetch the signing URL.
 */

export const config = {
  // Chromium PDF render needs ~10s on cold start; +10s for upload/distribute round-trips.
  maxDuration: 30,
  memory: 2048,
  // template-engine.ts loads HTML/CSS/woff2 at runtime from a computed
  // path — ncc can't detect it statically, so bundle it explicitly.
  includeFiles: '_pdf/templates/**',
};

const inputSchema = z.object({
  contract_id: z.string().uuid(),
  signer: z.object({
    name: z.string().min(2),
    email: z.string().email(),
    phone: z.string().optional(),
  }),
});

/**
 * Document types eligible for e-signature — the 7 registry default types
 * (migration 20260611120100). All of them render via `body_html` (Tiptap
 * global/dealer templates). Submitting a contract whose `document_type`
 * is not in this set fails fast with a clear error before any Documenso
 * side-effects fire.
 */
const E_SIG_SUPPORTED_DOCUMENT_TYPES = new Set([
  'oferta',
  'cvc_cadru',
  'anexa_spec',
  'gdpr',
  'pvr',
  'cvc_national',
  'test_drive',
]);

const DOCUMENSO_BASE_URL = process.env.DOCUMENSO_BASE_URL || 'https://semneaza.primkron.ro';
const DOCUMENSO_API_KEY = process.env.DOCUMENSO_API_KEY || '';

/**
 * Documenso recipient IDs are numeric and assigned at creation time.
 * They show up on the document after it's created — we read them back
 * via getDocument() before placing fields.
 */
async function placeSignatureField(
  client: DocumensoClient,
  documentId: number,
  pageNumber: number
) {
  const doc = await client.getDocument(documentId);
  const recipient = doc.recipients[0];
  if (!recipient) {
    throw new Error('Documenso nu a returnat niciun destinatar pentru document.');
  }
  await client.createFields(documentId, [
    {
      ...DEFAULT_SIGNATURE_FIELD,
      recipientId: recipient.id,
      pageNumber,
    },
  ]);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
  }
  if (!DOCUMENSO_API_KEY) {
    return res.status(500).json({
      error: 'Documenso API key not configured on server.',
      code: 'CONFIG_MISSING',
    });
  }

  try {
    const { user, userClient } = await authenticateRequest(req.headers.authorization);

    const parsed = inputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Date invalide.',
        code: 'VALIDATION_ERROR',
      });
    }
    const { contract_id, signer } = parsed.data;

    // 1. Fetch contract row + check current status / idempotency.
    //    body_json drives signature anchor extraction (T2.2 v2);
    //    dealership_id resolves the dealer recipient when the contract
    //    has a `dealer` anchor.
    const { data: contractRow, error: contractErr } = await userClient
      .from('contracts')
      .select(
        'id, status, document_type, contract_number, docuseal_submission_id, docuseal_template_id, body_json, dealership_id'
      )
      .eq('id', contract_id)
      .maybeSingle();
    if (contractErr) throw contractErr;
    if (!contractRow) {
      return res
        .status(404)
        .json({ error: 'Contract inexistent sau inaccesibil.', code: 'NOT_FOUND' });
    }

    // Codex audit (MED): drop `draft` from the allowlist. Under the
    // strict canonical path the dealer must explicitly mark `Generat`
    // first — sending a draft to e-sig without the explicit "generate"
    // step skips the chip-freeze and the snapshot.
    if (contractRow.status && !['generated', 'trimis'].includes(contractRow.status)) {
      return res.status(409).json({
        error: `Contractul are statusul "${contractRow.status}" — marchează-l ca generat înainte de a-l trimite la semnare.`,
        code: 'INVALID_STATE',
      });
    }

    // Surface unsupported document types upfront. The PDF render step
    // would otherwise fail with a cryptic ENOENT on the missing
    // template; in production this surfaces as a generic 500 (DOC-S6
    // gates stack traces). Validate here so the client sees what's
    // actually wrong.
    if (!E_SIG_SUPPORTED_DOCUMENT_TYPES.has(contractRow.document_type)) {
      return res.status(400).json({
        error: `Tipul documentului "${contractRow.document_type}" nu suportă semnătură electronică încă. Disponibil pentru: ${[...E_SIG_SUPPORTED_DOCUMENT_TYPES].join(', ')}.`,
        code: 'UNSUPPORTED_DOCUMENT_TYPE',
      });
    }

    const documenso = new DocumensoClient({
      baseUrl: DOCUMENSO_BASE_URL,
      apiKey: DOCUMENSO_API_KEY,
    });

    // 2. Idempotent path — document already exists, just return it.
    if (contractRow.docuseal_submission_id) {
      const existing = await documenso.getDocument(Number(contractRow.docuseal_submission_id));
      // DOC-S4 — verify Documenso's stored externalId matches our
      // contract. Defends against a corrupted docuseal_submission_id
      // (manual DB edit, race condition) returning another tenant's
      // signing token to the caller.
      if (existing.externalId && existing.externalId !== contract_id) {
        console.error(
          '[submit-to-docuseal] externalId mismatch:',
          `contract=${contract_id} documensoExternalId=${existing.externalId}`
        );
        return res.status(500).json({
          error: 'Document Documenso nu corespunde contractului. Contactați administratorul.',
          code: 'EXTERNAL_ID_MISMATCH',
        });
      }
      const token = existing.recipients[0]?.token;
      const signUrl = token ? `${DOCUMENSO_BASE_URL}/sign/${token}` : null;
      return res.status(200).json({
        submission_id: existing.id,
        template_id: contractRow.docuseal_template_id,
        sign_url: signUrl,
        status: existing.status,
        idempotent: true,
      });
    }

    // DOC-S7 — atomic claim before any Documenso side-effects. Two
    // concurrent requests would otherwise both pass the idempotent
    // check above and create two Documenso documents. Claim by flipping
    // `docuseal_status` from NULL → 'submitting'; whoever wins the row
    // lock proceeds, the loser bails with 409. Service role used here
    // to bypass the slice-3 trigger that blocks user-side writes to
    // docuseal_*. The `try/finally` below releases the claim if any
    // step before the final UPDATE throws.
    const serviceClient = getServiceClient();
    const { data: claimed, error: claimErr } = await serviceClient
      .from('contracts')
      .update({ docuseal_status: 'submitting' })
      .eq('id', contract_id)
      .eq('dealership_id', user.dealership_id)
      .is('docuseal_submission_id', null)
      .is('docuseal_status', null)
      .select('id')
      .maybeSingle();

    if (claimErr) {
      throw new Error(`Eroare blocare contract: ${claimErr.message}`);
    }
    if (!claimed) {
      return res.status(409).json({
        error:
          'Documentul este deja în curs de trimitere sau a fost trimis. Reîncercați în câteva secunde.',
        code: 'SUBMISSION_IN_PROGRESS',
      });
    }

    let claimReleased = false;
    try {
      // 3. Render PDF via Chromium — same pipeline generate-pdf uses,
      //    including the Slice 7b body_html branch when the contract has
      //    been authored in the Tiptap editor (so signature anchors,
      //    chips, page-breaks render as the dealer designed them).
      const data = await fetchContractData(
        userClient,
        contract_id,
        user.dealership_id,
        user.full_name
      );
      data.documentType = contractRow.document_type;

      const contractBodyHtml =
        typeof (data as { bodyHtml?: string | null }).bodyHtml === 'string'
          ? (data as { bodyHtml: string }).bodyHtml
          : null;

      // Contracts render exclusively from `body_html` — the legacy
      // Handlebars contract templates were removed. Empty body → clean
      // 422; the finally block below releases the 'submitting' claim.
      if (!contractBodyHtml || contractBodyHtml.trim().length === 0) {
        return res.status(422).json({
          error: 'Documentul nu are conținut — deschide editorul și salvează șablonul.',
          code: 'EMPTY_BODY_HTML',
        });
      }

      // #5 Phase 3: same dealer-signature injection as generate-pdf so the
      // PDF sent to Documenso shows the dealer's configured signature.
      const html = renderBodyHtmlDocument(contractBodyHtml, data.dealerSignature);
      // Same chrome path as generate-pdf — logo header + dealership
      // identity footer; CHROMELESS_DOCUMENT_TYPES (cvc_national) render
      // bare via buildContractChrome returning undefined.
      const chrome: PdfRenderChrome | undefined = buildContractChrome(
        data.dealership,
        contractRow.document_type
      );
      const pdfBuffer = await renderHtmlToPdf(html, chrome);

      if (pdfBuffer.length < 1024) {
        throw new Error('PDF generat este gol sau corupt.');
      }

      // 4. Mirror the rendered (unsigned) PDF into private Storage so
      //    the "Versiuni document" UI can show it later without
      //    re-rendering. Path mirrors the signed-PDF convention:
      //    contract-files/{dealership}/contracts/{stage}/{contractId}.pdf.
      const originalPath = `${user.dealership_id}/contracts/original/${contract_id}.pdf`;
      const { error: originalUploadErr } = await serviceClient.storage
        .from('contract-files')
        .upload(originalPath, pdfBuffer, {
          contentType: 'application/pdf',
          upsert: true,
        });
      if (originalUploadErr) {
        // Don't fail the whole flow — the Documenso submission is what
        // matters. Log + continue; original_pdf_path stays null.
        console.error(
          '[submit-to-docuseal] original PDF mirror failed:',
          originalUploadErr.message
        );
      }

      // 4a. Walk body_json for signature anchors. If a dealer anchor
      //     exists, fetch the dealership email and add it as a second
      //     recipient. Customer is always added.
      const anchors = countSignatureAnchors(contractRow.body_json);
      const recipients: Array<{ name: string; email: string; role: 'SIGNER' }> = [
        { name: signer.name, email: signer.email, role: 'SIGNER' },
      ];

      let dealerRecipientEmail: string | null = null;
      if (anchors.dealer > 0) {
        const { data: dealershipRow, error: dealerErr } = await serviceClient
          .from('dealerships')
          .select('company_name, email, email_status')
          .eq('id', contractRow.dealership_id)
          .maybeSingle();
        if (dealerErr) {
          console.error('[submit-to-docuseal] dealership fetch failed:', dealerErr.message);
        }
        if (
          dealershipRow?.email &&
          dealershipRow.email_status !== 'bounced' &&
          dealershipRow.email_status !== 'complained'
        ) {
          dealerRecipientEmail = dealershipRow.email;
          recipients.push({
            name: dealershipRow.company_name,
            email: dealershipRow.email,
            role: 'SIGNER',
          });
        } else {
          console.warn(
            '[submit-to-docuseal] dealer anchor present but dealership email unusable; falling back to customer-only sign flow'
          );
        }
      }

      const docTitle = `${contractRow.contract_number || contract_id.slice(0, 8)} — ${contractRow.document_type}`;
      const created = await documenso.createDocument({
        title: docTitle,
        externalId: contract_id,
        pdf: new Uint8Array(pdfBuffer),
        recipients,
      });

      // 4b. Place signature fields per anchor on the last page.
      //
      // Recipients come back from Documenso in creation order; we map
      // them by signer based on `recipients[]` order above. Customer is
      // always recipients[0]; dealer (when present) is recipients[1].
      //
      // When body_json has no anchors at all (legacy contracts without
      // Tiptap markers), fall back to the legacy single-field placement
      // so the existing fleet keeps working unchanged.
      const totalAnchors = anchors.dealer + anchors.customer;
      if (totalAnchors === 0) {
        await placeSignatureField(documenso, created.id, 1);
      } else {
        const docDetail = await documenso.getDocument(created.id);
        const customerRecipient = docDetail.recipients.find((r) => r.email === signer.email);
        const dealerRecipient = dealerRecipientEmail
          ? docDetail.recipients.find((r) => r.email === dealerRecipientEmail)
          : null;
        const recipientIds: Partial<Record<'dealer' | 'customer', number>> = {};
        if (customerRecipient) recipientIds.customer = customerRecipient.id;
        if (dealerRecipient) recipientIds.dealer = dealerRecipient.id;

        const pageCount = await getPdfPageCount(pdfBuffer);
        const fields = buildAnchorFields({
          recipientIds,
          // If we couldn't add the dealer recipient (no email / bounced),
          // skip dealer fields so we don't try to place fields without
          // a matching recipient id.
          anchors: {
            customer: anchors.customer,
            dealer: dealerRecipient ? anchors.dealer : 0,
          },
          pageCount,
        });
        if (fields.length > 0) {
          await documenso.createFields(created.id, fields);
        } else {
          // Anchors existed but neither signer's recipient resolved —
          // fall back to legacy placement so the document still gets a
          // signable field rather than going out empty.
          await placeSignatureField(documenso, created.id, 1);
        }
      }

      // 4c. Move from DRAFT → PENDING and trigger the email.
      await documenso.distribute({
        documentId: created.id,
        subject: `Contract ${contractRow.contract_number ?? ''} — semnare electronică`,
        message:
          'Bună ziua, vă rugăm să verificați și să semnați electronic contractul atașat. Mulțumim!',
        language: 'en',
      });

      // 5. Persist + flip contract status. (serviceClient was created
      //    above for the atomic claim — reuse it.)
      // DOC-S13 — only set `original_pdf_path` if the upload succeeded;
      //   omitting the key on error preserves any prior value.
      // DOC-S20 — `created.envelopeId` may be undefined on some
      //   Documenso versions; coalesce to null.
      const updatePayload: Record<string, unknown> = {
        docuseal_template_id: created.envelopeId ?? null,
        docuseal_submission_id: String(created.id),
        docuseal_status: 'sent',
        docuseal_sent_at: new Date().toISOString(),
        status: 'trimis',
      };
      if (!originalUploadErr) {
        updatePayload.original_pdf_path = originalPath;
      }
      const { error: updateErr } = await serviceClient
        .from('contracts')
        .update(updatePayload)
        .eq('id', contract_id)
        .eq('dealership_id', user.dealership_id);
      if (updateErr) {
        throw new Error(`Eroare salvare document: ${updateErr.message}`);
      }
      // The final UPDATE wrote docuseal_status='sent' which clears the
      // 'submitting' claim. From here the row is in its final state and
      // the finally block below must NOT roll back.
      claimReleased = true;

      // Fetch the document one more time so we can return the
      // recipient's signing URL. Documenso stores the token on each
      // recipient — public sign URL is `${baseUrl}/sign/${token}`.
      const distributed = await documenso.getDocument(created.id);
      const token = distributed.recipients[0]?.token;
      const signUrl = token ? `${DOCUMENSO_BASE_URL}/sign/${token}` : null;

      return res.status(200).json({
        submission_id: created.id,
        template_id: created.envelopeId,
        sign_url: signUrl,
        status: distributed.status,
        idempotent: false,
      });
    } finally {
      // DOC-S7 — release the 'submitting' claim if anything before the
      // final UPDATE threw. Ignore errors during release; the operator
      // can also manually reset docuseal_status to NULL.
      if (!claimReleased) {
        await serviceClient
          .from('contracts')
          .update({ docuseal_status: null })
          .eq('id', contract_id)
          .is('docuseal_submission_id', null)
          .then(({ error: releaseErr }) => {
            if (releaseErr) {
              console.error('[submit-to-docuseal] claim release failed:', releaseErr.message);
            }
          });
      }
    }
  } catch (error) {
    if (error instanceof AuthError) {
      return res.status(error.statusCode).json({ error: error.message, code: 'UNAUTHORIZED' });
    }
    if (error instanceof DocumensoError) {
      // DOC-S10 — log Documenso error body server-side; never forward
      // it to the browser. Upstream payloads can contain internal
      // identifiers, configuration hints, or token fragments.
      console.error('[submit-to-docuseal] Documenso error:', error.message, error.body);
      return res.status(502).json({
        error: 'Documenso a returnat eroare. Vă rugăm să reîncercați.',
        code: 'DOCUMENSO_FAIL',
      });
    }
    const message = error instanceof Error ? error.message : 'Eroare necunoscută';
    const stack = error instanceof Error ? error.stack : undefined;
    console.error('[submit-to-docuseal] Error:', message, stack);
    // DOC-S6 — gate stack-trace leak behind NODE_ENV. Production callers
    // get a generic message; the full stack stays in server logs.
    const isDev = process.env.NODE_ENV !== 'production';
    return res.status(500).json({
      error:
        message.startsWith('Eroare') || message.startsWith('Nu ')
          ? message
          : 'Trimiterea la semnare a eșuat. Reîncercați sau contactați administratorul.',
      code: 'SUBMIT_FAILED',
      ...(isDev ? { debug: { message, stack: stack?.split('\n').slice(0, 6) } } : {}),
    });
  }
}
