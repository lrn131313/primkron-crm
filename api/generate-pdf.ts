import type { VercelRequest, VercelResponse } from '@vercel/node';
import { stampFloatingSignatures } from './_lib/floatingSignatures.js';
import { fetchCarShareData } from './_pdf/data/fetchCarShareData.js';
import { type ContractPdfData, fetchContractData } from './_pdf/data/fetchContractData.js';
import { type PdfRenderChrome, renderHtmlToPdf } from './_pdf/renderer.js';
import { AuthError, authenticateRequest, getServiceClient } from './_pdf/utils/auth.js';
import { buildContractChrome } from './_pdf/utils/footer.js';
import { renderBodyHtmlDocument, renderTemplate } from './_pdf/utils/template-engine.js';
import { generatePdfSchema } from './_pdf/utils/validation.js';

export const config = {
  maxDuration: 30,
  memory: 2048,
  // Templates dir is read at runtime via fs.readFileSync from a computed path
  // (path.join(__dirname, '..', 'templates')) — ncc can't detect that
  // statically, so include it explicitly. Path is relative to this file.
  includeFiles: '_pdf/templates/**',
};

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed', code: 'METHOD_NOT_ALLOWED' });
  }

  try {
    // 1. Authenticate
    const { user, userClient } = await authenticateRequest(req.headers.authorization);

    // 2. Validate
    const parsed = generatePdfSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Date invalide.',
        code: 'VALIDATION_ERROR',
      });
    }

    const { entityType, entityId, documentType, preview } = parsed.data;

    // 3. Fetch data (RLS enforced via user JWT)
    let templateData: Record<string, unknown>;
    let documentNumber: string;

    switch (entityType) {
      case 'contract': {
        const data = await fetchContractData(
          userClient,
          entityId,
          user.dealership_id,
          user.full_name
        );
        data.documentType = documentType;
        templateData = data as unknown as Record<string, unknown>;
        documentNumber = data.contract.contract_number;
        break;
      }
      case 'car_share': {
        const data = await fetchCarShareData(userClient, entityId, user.dealership_id);
        templateData = data as unknown as Record<string, unknown>;
        documentNumber = `SHARE-${entityId.slice(0, 8).toUpperCase()}`;
        break;
      }
      default:
        return res.status(400).json({ error: 'Tip entitate invalid.', code: 'VALIDATION_ERROR' });
    }

    // 4. Render HTML — contracts render exclusively from `body_html`
    // (Tiptap editor content; the legacy Handlebars contract templates
    // were removed). An empty body means the editor was never saved for
    // this document → clean 422 instead of an unreachable-template 500.
    // car_share keeps its Handlebars template.
    let html: string;
    let chrome: PdfRenderChrome | undefined;

    if (entityType === 'contract') {
      const contractBodyHtml =
        typeof (templateData as { bodyHtml?: string | null }).bodyHtml === 'string'
          ? (templateData as { bodyHtml: string }).bodyHtml
          : null;

      if (!contractBodyHtml || contractBodyHtml.trim().length === 0) {
        return res.status(422).json({
          error: 'Documentul nu are conținut — deschide editorul și salvează șablonul.',
          code: 'EMPTY_BODY_HTML',
        });
      }

      // #5 Phase 3: pass the resolved dealer signature so the body_html
      // `dealerSignature` placeholders render the configured image/typed/drawn
      // signature (WYSIWYG with the editor).
      const { dealership, dealerSignature } = templateData as unknown as ContractPdfData;
      html = renderBodyHtmlDocument(contractBodyHtml, dealerSignature);
      // Slice 7b.2: the body_html branch gets the Puppeteer chrome
      // (logo header + dealership identity footer + page numbers in the
      // page margins). The car_share Handlebars template paints its own
      // letterhead inline, so chrome would double up there.
      // CHROMELESS_DOCUMENT_TYPES (cvc_national — official form) render
      // bare: buildContractChrome returns undefined for those.
      chrome = buildContractChrome(dealership, documentType);
    } else {
      html = renderTemplate(entityType, documentType, templateData);
    }

    // 5. Convert to PDF via Chromium
    let pdfBuffer = await renderHtmlToPdf(html, chrome);

    // Validate output
    if (pdfBuffer.length < 1024) {
      throw new Error('PDF generat este gol sau corupt.');
    }

    // 5b. Stamp confirmed floating dealer signatures with pdf-lib (Slice 2).
    // Runs BEFORE both the preview return and the upload so the previewed and
    // the stored PDF are byte-identical. Fast no-op when there are no confirmed
    // placements. Contracts only — car_share has no editor body.
    if (entityType === 'contract') {
      const { bodyJson, dealerSignature } = templateData as unknown as ContractPdfData;
      const stamped = await stampFloatingSignatures(pdfBuffer, bodyJson, dealerSignature, entityId);
      pdfBuffer = Buffer.isBuffer(stamped) ? stamped : Buffer.from(stamped);
    }

    // 6. Preview mode — return blob directly
    if (preview || entityType === 'car_share') {
      const safeFileName = documentNumber.replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${safeFileName}-preview.pdf"`);
      return res.send(pdfBuffer);
    }

    // 7. Upload to Storage (service role)
    const serviceClient = getServiceClient();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '').slice(0, 15);
    const safeName = documentNumber.replace(/[^a-zA-Z0-9._-]/g, '-');
    const storagePath = `${user.dealership_id}/documents/${entityType}/${documentType}/${safeName}-${timestamp}.pdf`;

    const { error: uploadError } = await serviceClient.storage
      .from('dealership_assets')
      .upload(storagePath, pdfBuffer, {
        contentType: 'application/pdf',
        upsert: false,
      });

    if (uploadError) {
      throw new Error(`Eroare la salvarea PDF: ${uploadError.message}`);
    }

    // 8. Get signed URL (4h TTL)
    const { data: urlData, error: signedUrlError } = await serviceClient.storage
      .from('dealership_assets')
      .createSignedUrl(storagePath, 4 * 60 * 60);

    if (signedUrlError || !urlData?.signedUrl) {
      throw new Error('Eroare la generarea link-ului de descărcare.');
    }

    const signedUrl = urlData.signedUrl;

    // 9. Update record with storage path (bucket is private, so store path for on-demand signed URLs)
    if (entityType === 'contract') {
      // Status stays at whatever it was. The `Marchează generat` button on
      // the detail page is the explicit user action that flips draft →
      // generated (it also freezes chips). Auto-promoting on every PDF
      // generation deprived the user of the chance to review/edit the
      // draft before locking it. The .eq('status', 'draft') guard keeps
      // pdf_url updates scoped to drafts — regenerating a PDF on a
      // signed / trimis contract would replace the unsigned PDF behind
      // an already-immutable state.
      await serviceClient
        .from('contracts')
        .update({ pdf_url: storagePath })
        .eq('id', entityId)
        .eq('status', 'draft');
    }

    return res.status(200).json({
      pdfUrl: storagePath,
      signedUrl,
      fileName: `${safeName}-${timestamp}.pdf`,
    });
  } catch (error) {
    if (error instanceof AuthError) {
      return res.status(error.statusCode).json({ error: error.message, code: 'UNAUTHORIZED' });
    }
    const message = error instanceof Error ? error.message : 'Eroare necunoscută';
    console.error('[generate-pdf] Error:', message);
    return res.status(500).json({
      error:
        message.startsWith('Eroare') || message.startsWith('Nu ')
          ? message
          : 'Generarea PDF a eșuat. Încearcă din nou.',
      code: 'RENDER_FAILED',
    });
  }
}
