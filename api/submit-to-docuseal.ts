import type { VercelRequest, VercelResponse } from '@vercel/node';
import { z } from 'zod';
import { DocuSealClient, DocuSealError, SIGNATURE_FIELD_HTML } from './_lib/docuseal.js';
import { fetchContractData } from './_pdf/data/fetchContractData.js';
import { AuthError, authenticateRequest, getServiceClient } from './_pdf/utils/auth.js';
import { renderTemplate } from './_pdf/utils/template-engine.js';

/**
 * D-U6 Slice 8b.2 — Send a contract to DocuSeal for signing.
 *
 * Flow:
 *   1. Authenticate caller via JWT (RLS enforced).
 *   2. Fetch the contract + customer + dealer data (same path as
 *      generate-pdf — RLS-scoped).
 *   3. Render the PDF using the same Handlebars template the PDF
 *      endpoint uses today (Slice 7b will pivot this to body_html).
 *   4. Upload to DocuSeal:
 *        a. POST /api/templates/pdf (one-shot template per contract,
 *           with a single signature field bottom-right of last page).
 *        b. POST /api/submissions (sends email immediately).
 *   5. Persist `docuseal_template_id`, `docuseal_submission_id`,
 *      `docuseal_status='sent'`, flip contract `status='trimis'` and
 *      stamp `docuseal_sent_at`.
 *
 * Idempotency: if `docuseal_submission_id` is already set on the row
 * we short-circuit and just return the existing submission so the UI
 * can fetch the signing URL.
 */

export const config = {
  // No Chromium on this endpoint — we ship raw HTML to DocuSeal and let
  // it render. 10s is plenty for the network round-trips.
  maxDuration: 30,
  memory: 1024,
  // template-engine.ts loads HTML/CSS/woff2 at runtime from a computed
  // path (path.join(__dirname, '..', 'templates')) — ncc can't detect
  // it statically, so bundle the templates dir explicitly.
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

const DOCUSEAL_BASE_URL = process.env.DOCUSEAL_BASE_URL || 'https://semneaza.primkron.ro';
const DOCUSEAL_API_KEY = process.env.DOCUSEAL_API_KEY || '';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
  }
  if (!DOCUSEAL_API_KEY) {
    return res.status(500).json({
      error: 'DocuSeal API key not configured on server.',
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
    const { data: contractRow, error: contractErr } = await userClient
      .from('contracts')
      .select(
        'id, status, document_type, contract_number, docuseal_submission_id, docuseal_template_id'
      )
      .eq('id', contract_id)
      .maybeSingle();
    if (contractErr) throw contractErr;
    if (!contractRow) {
      return res
        .status(404)
        .json({ error: 'Contract inexistent sau inaccesibil.', code: 'NOT_FOUND' });
    }

    // Allow only `generated` and `trimis` (re-send). Block `signed`,
    // `cancelled`, `reziliat`, etc.
    if (contractRow.status && !['generated', 'trimis', 'draft'].includes(contractRow.status)) {
      return res.status(409).json({
        error: `Contractul are statusul "${contractRow.status}" — nu mai poate fi trimis la semnare.`,
        code: 'INVALID_STATE',
      });
    }

    const docuseal = new DocuSealClient({
      baseUrl: DOCUSEAL_BASE_URL,
      apiKey: DOCUSEAL_API_KEY,
    });

    // 2. Idempotent path — submission already exists, just return it.
    if (contractRow.docuseal_submission_id) {
      const existing = await docuseal.getSubmission(contractRow.docuseal_submission_id);
      const signUrl = existing.submitters[0]
        ? `${DOCUSEAL_BASE_URL}/s/${existing.submitters[0].id}`
        : null;
      return res.status(200).json({
        submission_id: existing.id,
        template_id: contractRow.docuseal_template_id,
        sign_url: signUrl,
        status: existing.status,
        idempotent: true,
      });
    }

    // 3. Render the same Handlebars HTML we'd send to Chromium for a
    //    download PDF, then append the DocuSeal signature-field tag at
    //    the bottom. DocuSeal renders HTML→PDF on its end and detects
    //    the field tag automatically — no client-side Chromium needed.
    const data = await fetchContractData(
      userClient,
      contract_id,
      user.dealership_id,
      user.full_name
    );
    data.documentType = contractRow.document_type;
    const baseHtml = renderTemplate(
      'contract',
      contractRow.document_type,
      data as unknown as Record<string, unknown>
    );
    // Inject signature field before </body> so DocuSeal places it on the
    // last rendered page. Fallback: append at end if </body> is missing.
    const htmlWithSignature = baseHtml.includes('</body>')
      ? baseHtml.replace('</body>', `${SIGNATURE_FIELD_HTML}</body>`)
      : `${baseHtml}\n${SIGNATURE_FIELD_HTML}`;

    // 4a. Upload HTML to DocuSeal — community edition only exposes this
    //     route (PDF + DOCX templates are Pro-only). DocuSeal renders
    //     the PDF on its side and creates a single-use template.
    const templateName = `${contractRow.contract_number || contract_id.slice(0, 8)} — ${contractRow.document_type}`;
    const template = await docuseal.createTemplateFromHtml({
      name: templateName,
      html: htmlWithSignature,
      size: 'A4',
      external_id: contract_id,
    });

    // 4b. Create the submission (sends signing email immediately).
    const submission = await docuseal.createSubmission({
      template_id: template.id,
      send_email: true,
      external_id: contract_id,
      signers: [
        {
          name: signer.name,
          email: signer.email,
          phone: signer.phone,
          external_id: contract_id,
        },
      ],
    });

    // 5. Persist back to contracts row (service-role for the targeted
    // update — RLS allows the dealer's own update, but using service
    // role here avoids RLS edge cases when many fields change at once).
    const serviceClient = getServiceClient();
    const { error: updateErr } = await serviceClient
      .from('contracts')
      .update({
        docuseal_template_id: String(template.id),
        docuseal_submission_id: String(submission.id),
        docuseal_status: 'sent',
        docuseal_sent_at: new Date().toISOString(),
        status: 'trimis',
      })
      .eq('id', contract_id);
    if (updateErr) {
      throw new Error(`Eroare salvare submission: ${updateErr.message}`);
    }

    const signUrl = submission.submitters[0]
      ? `${DOCUSEAL_BASE_URL}/s/${submission.submitters[0].id}`
      : null;

    return res.status(200).json({
      submission_id: submission.id,
      template_id: template.id,
      sign_url: signUrl,
      status: submission.status,
      idempotent: false,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return res.status(error.statusCode).json({ error: error.message, code: 'UNAUTHORIZED' });
    }
    if (error instanceof DocuSealError) {
      return res.status(502).json({
        error: `DocuSeal a returnat eroare: ${error.message}`,
        code: 'DOCUSEAL_FAIL',
        details: error.body,
      });
    }
    const message = error instanceof Error ? error.message : 'Eroare necunoscută';
    const stack = error instanceof Error ? error.stack : undefined;
    console.error('[submit-to-docuseal] Error:', message, stack);
    return res.status(500).json({
      error:
        message.startsWith('Eroare') || message.startsWith('Nu ')
          ? message
          : `Trimiterea la semnare a eșuat: ${message}`,
      code: 'SUBMIT_FAILED',
      debug: { message, stack: stack?.split('\n').slice(0, 6) },
    });
  }
}
