import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generatePdfSchema } from './pdf/utils/validation';
import { authenticateRequest, getServiceClient, AuthError } from './pdf/utils/auth';
import { renderTemplate } from './pdf/utils/template-engine';
import { renderHtmlToPdf } from './pdf/renderer';
import { fetchContractData } from './pdf/data/fetchContractData';
import { fetchSaleData } from './pdf/data/fetchSaleData';
import { fetchCarShareData } from './pdf/data/fetchCarShareData';

export const config = {
  maxDuration: 30,
  memory: 2048,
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
        const data = await fetchContractData(userClient, entityId, user.dealership_id, user.full_name);
        data.documentType = documentType;
        templateData = data as unknown as Record<string, unknown>;
        documentNumber = data.contract.contract_number;
        break;
      }
      case 'sale': {
        const data = await fetchSaleData(userClient, entityId, user.dealership_id, user.full_name);
        templateData = data as unknown as Record<string, unknown>;
        documentNumber = `PV-${entityId.slice(0, 8).toUpperCase()}`;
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

    // 4. Render HTML template
    const html = renderTemplate(entityType, documentType, templateData);

    // 5. Convert to PDF via Chromium
    const pdfBuffer = await renderHtmlToPdf(html);

    // Validate output
    if (pdfBuffer.length < 1024) {
      throw new Error('PDF generat este gol sau corupt.');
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
    const { data: publicUrlData } = serviceClient.storage
      .from('dealership_assets')
      .getPublicUrl(storagePath);

    // 9. Update record with pdf_url
    if (entityType === 'contract') {
      await serviceClient
        .from('contracts')
        .update({ pdf_url: publicUrlData.publicUrl, status: 'generated' })
        .eq('id', entityId);
    }

    return res.status(200).json({
      pdfUrl: publicUrlData.publicUrl,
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
      error: message.startsWith('Eroare') || message.startsWith('Nu ') ? message : 'Generarea PDF a eșuat. Încearcă din nou.',
      code: 'RENDER_FAILED',
    });
  }
}
