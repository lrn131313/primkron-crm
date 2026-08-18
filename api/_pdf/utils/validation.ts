import { z } from 'zod';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ENTITY_DOCUMENT_MAP: Record<string, string[]> = {
  // The 7 registry default types (migration 20260611120100). Contracts
  // render exclusively from `body_html` (Tiptap) — the legacy Handlebars
  // contract templates are gone. The former `sale: ['proces_verbal']`
  // entry was removed with them: the sale PV is now a `pvr` contract
  // document created via /documente/nou.
  contract: ['oferta', 'cvc_cadru', 'anexa_spec', 'gdpr', 'pvr', 'cvc_national', 'test_drive'],
  car_share: ['car_share'],
  // Un singur tip de document pentru toate cele patru feluri de factură
  // (standard/avans/storno/proformă): aceeaşi hârtie, aceeaşi aşezare, aceleaşi
  // margini. Ce se schimbă e doar eticheta din bandă, care vine din date.
  invoice: ['factura'],
};

export const generatePdfSchema = z
  .object({
    entityType: z.enum(['contract', 'car_share', 'invoice']),
    entityId: z.string().regex(UUID_REGEX, 'entityId must be a valid UUID'),
    documentType: z.string(),
    preview: z.boolean().optional().default(false),
  })
  .refine((data) => ENTITY_DOCUMENT_MAP[data.entityType]?.includes(data.documentType), {
    message: 'Invalid entityType + documentType combination',
    path: ['documentType'],
  });

export type GeneratePdfInput = z.infer<typeof generatePdfSchema>;
