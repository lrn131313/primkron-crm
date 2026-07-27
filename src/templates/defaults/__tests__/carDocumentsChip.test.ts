import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { CAR_DOCUMENTS } from '@/constants/carDocuments';
import { cvcCadruTemplate } from '../cvcCadru';
import { pvrTemplate } from '../pvr';

/**
 * Lista actelor predate apare în DOUĂ documente — contractul cadru art. 3.3
 * („Vânzătorul este obligat să remită Cumpărătorului următoarele documente")
 * și Anexa 3, procesul-verbal de predare-primire.
 *
 * Până pe 2026-07-27 fiecare își scria propria listă și NU se potriveau:
 * cadrul avea șase rânduri prepopulate identic pentru orice mașină, PV-ul șase
 * rânduri punctate goale. Un pachet generat promitea în contract șase documente
 * și nu consemna niciunul la predare. `tsc` nu vede așa ceva — se vede abia pe
 * hârtie, la client.
 *
 * Testul ăsta apără invariantul: o singură sursă (`cars.documents`, prin chip),
 * zero etichete de acte scrise direct în șabloane.
 */

function collectChips(node: JSONContent): string[] {
  const hits: string[] =
    node.type === 'contractVariable'
      ? [`${node.attrs?.sourceTable}.${node.attrs?.sourceField}`]
      : [];
  for (const child of node.content ?? []) {
    hits.push(...collectChips(child));
  }
  return hits;
}

function collectText(node: JSONContent): string {
  if (node.type === 'text') return node.text ?? '';
  return (node.content ?? []).map(collectText).join('\n');
}

const DOCS = [
  ['contractul cadru', cvcCadruTemplate],
  ['procesul-verbal de predare-primire', pvrTemplate],
] as const;

describe('lista actelor predate — o singură sursă în ambele documente', () => {
  it.each(DOCS)('%s conține exact un chip `car.documents`', (_name, template) => {
    const chips = collectChips(template.body).filter((key) => key === 'car.documents');
    expect(chips).toHaveLength(1);
  });

  it.each(DOCS)('%s nu scrie niciun act din catalog ca text fix', (_name, template) => {
    // Dacă cineva „ajută" adăugând înapoi un rând în șablon, cele două documente
    // încep iar să se contrazică — de data asta tăcut, fiindcă unul citește
    // mașina și celălalt un text înghețat în șablon.
    const body = collectText(template.body);
    const scrise = CAR_DOCUMENTS.filter((doc) => body.includes(doc));
    expect(scrise).toEqual([]);
  });

  it.each(DOCS)('%s păstrează ca text fix actele TRANZACȚIEI', (_name, template) => {
    // Exemplarul de contract și factura nu sunt atribute ale mașinii — n-au ce
    // căuta ca bife pe fișa ei, deci rămân în șablon. Dacă dispar de aici, lista
    // tipărită pierde două rânduri fără ca nimic să semnaleze.
    const body = collectText(template.body);
    expect(body).toContain('exemplar semnat al');
    expect(body).toContain('Factura fiscală');
  });

  it('cele două documente au aceleași acte de tranzacție, în aceeași ordine', () => {
    const linii = (template: (typeof DOCS)[number][1]) =>
      collectText(template.body)
        .split('\n')
        .filter((line) => line.trimStart().startsWith('–'))
        .map((line) => line.trim());

    expect(linii(cvcCadruTemplate)).toEqual([
      '– Un exemplar semnat al prezentului contract de vânzare-cumpărare;',
      '– Factura fiscală;',
    ]);
    // PV-ul spune „al contractului", nu „al prezentului contract": prezentul e
    // procesul-verbal, nu contractul.
    expect(linii(pvrTemplate)).toEqual([
      '– Un exemplar semnat al contractului de vânzare-cumpărare;',
      '– Factura fiscală;',
    ]);
  });
});
