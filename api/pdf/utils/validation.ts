import { z } from 'zod';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ENTITY_DOCUMENT_MAP: Record<string, string[]> = {
  contract: ['cvcs', 'cvc_cadru', 'oferta', 'pvr'],
  sale: ['proces_verbal'],
  car_share: ['car_share'],
};

export const generatePdfSchema = z
  .object({
    entityType: z.enum(['contract', 'sale', 'car_share']),
    entityId: z.string().regex(UUID_REGEX, 'entityId must be a valid UUID'),
    documentType: z.string(),
    preview: z.boolean().optional().default(false),
  })
  .refine(
    (data) => ENTITY_DOCUMENT_MAP[data.entityType]?.includes(data.documentType),
    {
      message: 'Invalid entityType + documentType combination',
      path: ['documentType'],
    }
  );

export type GeneratePdfInput = z.infer<typeof generatePdfSchema>;
