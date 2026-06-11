import { anexaSpecTemplate } from './anexaSpec';
import { cvcCadruTemplate } from './cvcCadru';
import { cvcNationalTemplate } from './cvcNational';
import { gdprTemplate } from './gdpr';
import { ofertaTemplate } from './oferta';
import { pvrTemplate } from './pvr';
import { testDriveTemplate } from './testDrive';
import type { DefaultTemplate } from './types';

export type { DefaultTemplate } from './types';

/**
 * Registry of the built-in default templates, seeded as GLOBAL rows
 * (`dealership_id IS NULL`) by `scripts/seed-default-templates.ts`.
 *
 * One import per template as Tasks 13–14 of the default-templates plan
 * land. Validity gates live in `__tests__/defaults.test.ts` — unique
 * registry slugs, chips present in CHIP_CATALOG, ≥1 signature anchor,
 * `generateHTML` round trip.
 */
export const DEFAULT_TEMPLATES: DefaultTemplate[] = [
  ofertaTemplate,
  cvcCadruTemplate,
  anexaSpecTemplate,
  gdprTemplate,
  pvrTemplate,
  cvcNationalTemplate,
  testDriveTemplate,
];
