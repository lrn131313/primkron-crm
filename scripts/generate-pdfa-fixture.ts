// Generates a sample PDF/A-2b fixture for CI validation. Mirrors what the
// production pipeline does: real font (NotoSans, locally available on the
// CI runner via apt) embedded with subset → convertToPdfA wrapper.
//
// Usage:
//   npx tsx scripts/generate-pdfa-fixture.ts <output.pdf>
//
// The CI workflow runs veraPDF against the generated file and asserts
// PDF/A-2b conformance. Local dev: same script, then point veraPDF at it.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument } from 'pdf-lib';
import { convertToPdfA } from '../api/_lib/pdfA.ts';

const FONT_CANDIDATES = [
  '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  // Mac runners (occasionally used) — fall back to system Helvetica TTF.
  '/System/Library/Fonts/Helvetica.ttc',
];

function findFont(): string {
  for (const path of FONT_CANDIDATES) {
    if (existsSync(path)) return path;
  }
  throw new Error(
    `No embeddable system TTF found. Tried:\n  ${FONT_CANDIDATES.join('\n  ')}\nInstall fonts-noto on the runner.`
  );
}

async function main(): Promise<void> {
  const outputPath = process.argv[2];
  if (!outputPath) {
    throw new Error('Usage: tsx scripts/generate-pdfa-fixture.ts <output.pdf>');
  }

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fontBytes = readFileSync(findFont());
  const font = await doc.embedFont(fontBytes, { subset: true });

  const page = doc.addPage([595, 842]);
  page.drawText('Contract test PDF/A-2b — fixture CI', {
    x: 50,
    y: 800,
    size: 18,
    font,
  });
  page.drawText('Vânzător: SC Test Auto SRL', { x: 50, y: 760, size: 12, font });
  page.drawText('Cumpărător: Ion Popescu', { x: 50, y: 740, size: 12, font });
  page.drawText('Vehicul: Dacia Logan, 2020', { x: 50, y: 720, size: 12, font });

  const inputBytes = await doc.save();
  const pdfaBytes = await convertToPdfA(inputBytes, {
    title: 'Contract CVCS test fixture',
    documentId: '550e8400-e29b-41d4-a716-446655440000',
  });

  writeFileSync(outputPath, pdfaBytes);
  console.log(`Wrote ${pdfaBytes.length} bytes to ${outputPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
