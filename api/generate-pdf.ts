import type { VercelRequest, VercelResponse } from '@vercel/node';
import { fetchCarShareData } from './_pdf/data/fetchCarShareData.js';
import { type ContractPdfData, fetchContractData } from './_pdf/data/fetchContractData.js';
import { fetchInvoiceData } from './_pdf/data/fetchInvoiceData.js';
import { type PdfRenderChrome, renderHtmlToPdf } from './_pdf/renderer.js';
import { AuthError, authenticateRequest, getServiceClient } from './_pdf/utils/auth.js';
import { buildContractChrome } from './_pdf/utils/footer.js';
import { CONTRACT_PDF_SIGNED_URL_TTL_SECONDS } from './_pdf/utils/signedUrl.js';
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

/**
 * Numele sub care se descarcă PDF-ul.
 *
 * # Ce era
 *
 * Doar numărul: `CC-2026-0018.pdf`. Cu 300 de acte în folderul Descărcări,
 * dealerul nu le deosebește — trebuie să deschidă fiecare ca să vadă al cui e.
 *
 * # Ce e acum
 *
 * `CC-2026-0018 - Popescu Ion - Tesla Model 3.pdf`
 *
 * Numărul rămâne PRIMUL, ca sortarea alfabetică să grupeze în continuare actele
 * pe tip și pe ordinea emiterii — dacă am pune numele clientului în față, dosarul
 * s-ar amesteca. Restul se adaugă doar cât e disponibil: un document fără client
 * (sau fără mașină) iese exact ca înainte.
 *
 * ⚠️ Numai antetul HTTP se schimbă. Calea din depozitul de fișiere rămâne cea
 * veche (`{dealer}/documents/…/{număr}-{clipă}.pdf`), fiindcă `pdf_url` deja
 * scris în `contracts` arată către ea; a schimba-o ar rupe butonul „Descarcă"
 * pentru toate documentele generate până acum.
 */
export function numeDeFisier(
  documentNumber: string,
  templateData: Record<string, unknown>,
  preview: boolean
): string {
  const date = templateData as {
    customer?: {
      first_name?: string | null;
      last_name?: string | null;
      company_name?: string | null;
      /** Facturile poartă numele clientului ca UN singur şir, îngheţat la
       *  emitere (`invoices.customer_name`) — nu prenume + nume separat. */
      name?: string | null;
    } | null;
    car?: { make?: string | null; model?: string | null } | null;
  };

  const client = date.customer?.company_name?.trim()
    ? date.customer.company_name.trim()
    : date.customer?.name?.trim()
      ? date.customer.name.trim()
      : [date.customer?.first_name, date.customer?.last_name]
          .filter((x) => typeof x === 'string' && x.trim() !== '')
          .join(' ')
          .trim();
  const masina = [date.car?.make, date.car?.model]
    .filter((x) => typeof x === 'string' && x.trim() !== '')
    .join(' ')
    .trim();

  const bucati = [documentNumber, client, masina].filter((x) => x !== '');
  // Diacriticele și semnele se scot: un nume de fișier trece prin antet HTTP,
  // prin sisteme de fișiere diferite și prin arhivele de e-mail. „Ș" scris în
  // `Content-Disposition` fără codare ajunge o dată „S", altă dată „?".
  const curat = bucati
    .join(' - ')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9 ._-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

  return `${curat}${preview ? ' - previzualizare' : ''}.pdf`;
}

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
    // Contract lifecycle status — decides whether the rendered PDF is
    // persisted (draft/generated) or returned inline (trimis/signed/…).
    let contractStatus: string | null = null;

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
        contractStatus = data.contract.status;
        break;
      }
      case 'car_share': {
        const data = await fetchCarShareData(userClient, entityId, user.dealership_id);
        templateData = data as unknown as Record<string, unknown>;
        documentNumber = `SHARE-${entityId.slice(0, 8).toUpperCase()}`;
        break;
      }
      case 'invoice': {
        const data = await fetchInvoiceData(userClient, entityId, user.dealership_id);
        templateData = data as unknown as Record<string, unknown>;
        // Numărul FISCAL, dacă îl are. O ciornă poartă `DRAFT-<uuid>` sau nimic;
        // atunci fişierul iese ca „Ciorna factura - Client - Maşină.pdf", ca
        // dealerul să nu confunde o previzualizare cu un act.
        documentNumber =
          data.invoice.invoice_number && !/^(DRAFT|TEST-LIVE)-/.test(data.invoice.invoice_number)
            ? data.invoice.invoice_number
            : 'Ciorna factura';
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
      html = renderBodyHtmlDocument(contractBodyHtml, dealerSignature, documentType);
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

    // 5. Convert to PDF via Chromium. Confirmed floating dealer signatures are
    // rendered as content-anchored CSS (fillDealerSignature, inside
    // renderBodyHtmlDocument above) — no post-render pdf-lib stamp — so the PDF
    // matches the editor overlay + preview exactly regardless of pagination.
    const pdfBuffer = await renderHtmlToPdf(html, chrome, documentType);

    // Validate output
    if (pdfBuffer.length < 1024) {
      throw new Error('PDF generat este gol sau corupt.');
    }

    // 6. Inline responses — no upload, no persist:
    //    * preview mode / car_share (as before);
    //    * FACTURILE, mereu. Hârtia se face din coloanele îngheţate ale
    //      facturii, deci se poate reface identic oricând — iar o a doua copie a
    //      unui act fiscal, ţinută în depozit, e o răspundere (ştergere, GDPR,
    //      versiuni care se despart), nu un serviciu. `persistable` e deja
    //      `false` pentru ele, prin `entityType === 'contract'`;
    //    * contracts whose status is OUTSIDE draft/generated — pdf_url writes
    //      are excluded for them anyway (see step 9), so uploading would only
    //      accumulate orphan PII objects in contract-files on every on-demand
    //      „Descarcă PDF" of a legacy trimis/signed doc. The client hooks
    //      handle blob responses already (object-URL tab).
    const persistable =
      entityType === 'contract' && (contractStatus === 'draft' || contractStatus === 'generated');
    if (preview || entityType === 'car_share' || !persistable) {
      const safeFileName = numeDeFisier(documentNumber, templateData, preview);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="${safeFileName}"`);
      return res.send(pdfBuffer);
    }

    // 7. Upload to Storage (service role).
    //
    // Bucket: `contract-files` — PRIVATE (hardened in 20260504100000), PDF in
    // allowed_mime_types, and its Storage RLS scopes reads to
    // `(storage.foldername(name))[1] = profile.dealership_id` — which the path
    // below satisfies — so the client can mint its own signed URLs for the
    // "Descarcă PDF" button. Previously this uploaded to `dealership_assets`,
    // which is PUBLIC (logos): contract PDFs carry CNP/adresă/preț and must
    // not be permanently URL-fetchable. No data migration needed — zero rows
    // ever had pdf_url set when the bucket moved (2026-07-02).
    const serviceClient = getServiceClient();
    // Millisecond-precision stamp (digits only): the old 15-char slice of the
    // ISO string was MINUTE-granular (hyphens survived the [:.] strip), so a
    // revert → re-mark within the same minute collided with upsert:false → 409.
    const timestamp = new Date().toISOString().replace(/\D/g, '');
    const safeName = documentNumber.replace(/[^a-zA-Z0-9._-]/g, '-');
    const storagePath = `${user.dealership_id}/documents/${entityType}/${documentType}/${safeName}-${timestamp}.pdf`;

    const { error: uploadError } = await serviceClient.storage
      .from('contract-files')
      .upload(storagePath, pdfBuffer, {
        contentType: 'application/pdf',
        upsert: false,
      });

    if (uploadError) {
      throw new Error(`Eroare la salvarea PDF: ${uploadError.message}`);
    }

    // 8. Legătura de descărcare. Vezi `signedUrl.ts` pentru de ce 10 minute
    // și nu 4 ore: adresa se folosește imediat, dar PDF-ul conține CNP-ul.
    const { data: urlData, error: signedUrlError } = await serviceClient.storage
      .from('contract-files')
      .createSignedUrl(storagePath, CONTRACT_PDF_SIGNED_URL_TTL_SECONDS);

    if (signedUrlError || !urlData?.signedUrl) {
      throw new Error('Eroare la generarea link-ului de descărcare.');
    }

    const signedUrl = urlData.signedUrl;

    // 9. Update record with storage path (bucket is private, so store path for on-demand signed URLs)
    if (entityType === 'contract') {
      // Status stays at whatever it was. `Marchează generat` is the explicit
      // user action that flips draft → generated (it freezes chips AND —
      // since 2026-07-02 — triggers THIS endpoint silently while the row is
      // still draft, so pdf_url is persisted as part of marking). The status
      // allowlist keeps pdf_url writes to draft + generated:
      //   * draft     — the canonical write, during Marchează generat;
      //   * generated — self-heal for contracts marked generated BEFORE the
      //     flow existed (pdf_url NULL): their „Descarcă PDF" regenerates
      //     on-demand and persists here so the next download is instant.
      //     The body is frozen at that point, so the output is identical.
      //   * trimis/signed stay excluded — regenerating would swap the PDF
      //     behind an already-immutable state.
      //
      // 🟥 Fișierul vechi rămânea în depozit. Fiecare regenerare urca unul nou
      // (numele poartă ora, la milisecundă) și rescria doar rubrica; cel de
      // dinainte nu-l mai cerea nimeni, dar stătea acolo cu CNP-ul omului în el.
      // Măsurat pe 17 aug 2026: `CC-2026-000008` avea PATRU copii ale aceluiaşi
      // PDF, dintre care una singură folosită.
      //
      // Deci: se ia calea veche ÎNAINTE, se scrie cea nouă, iar cea veche se
      // scoate din depozit — dar numai dacă scrierea chiar a prins un rând
      // (`.select()`). Dacă n-a prins, rubrica arată încă spre fişierul vechi,
      // deci ăla NU se atinge. E o centură peste bretele: pasul 6 se întoarce
      // deja mai devreme pentru `trimis`/`signed` (răspunde cu PDF-ul în
      // trupul cererii, fără să urce nimic), aşa că aici n-ar trebui să ajungă
      // niciodată o stare din afara listei. Dacă lista aia se lărgeşte cândva
      // şi cele două se desincronizează, verificarea de aici opreşte ştergerea
      // unui fişier care încă e folosit.
      const { data: inainte } = await serviceClient
        .from('contracts')
        .select('pdf_url')
        .eq('id', entityId)
        .maybeSingle();
      const caleaVeche = (inainte as { pdf_url: string | null } | null)?.pdf_url ?? null;

      const { data: scris } = await serviceClient
        .from('contracts')
        .update({ pdf_url: storagePath })
        .eq('id', entityId)
        .in('status', ['draft', 'generated'])
        .select('id');

      const aPrins = Array.isArray(scris) && scris.length > 0;
      if (aPrins && caleaVeche && caleaVeche !== storagePath) {
        const { error: eroareStergere } = await serviceClient.storage
          .from('contract-files')
          .remove([caleaVeche]);
        if (eroareStergere) {
          // PDF-ul nou e deja legat de document, deci omul are ce descărca.
          // O eroare aici lasă doar un fişier fără stăpân — se scrie în jurnal,
          // nu se aruncă înapoi în faţa omului o generare care a reuşit.
          console.error('[generate-pdf] PDF-ul înlocuit n-a putut fi scos din depozit', {
            entityId,
            caleaVeche,
            mesaj: eroareStergere.message,
          });
        }
      }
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
