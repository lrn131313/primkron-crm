import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { anexaSpecTemplate } from '@/templates/defaults/anexaSpec';
import { cvcCadruTemplate } from '@/templates/defaults/cvcCadru';

/**
 * Contractul cadru îşi tipăreşte propriul număr pe faţă.
 *
 * Numărul e alocat de bază la INSERT (trigger `generate_contract_number`,
 * „CC-<an>-<6 cifre>"). Măsurat 2026-07-28: toate cele 336 de contracte din
 * bază au unul, maximul pe cadru fiind CC-2026-000057. Şablonul păstra însă în
 * locul lui punctele din draftul partenerului, iar numărul ajungea DOAR în
 * numele fişierului PDF.
 *
 * Rezultatul era un pachet care se autocontrazicea: Anexa 1 tipărea „Nr.
 * contract părinte: CC-2026-000057", iar contractul la care se referea spunea
 * „Nr. ...../.....". Testul fixează faptul că cele două vorbesc despre acelaşi
 * lucru.
 */

function chipuri(node: JSONContent): string[] {
  const aici =
    node.type === 'contractVariable'
      ? [`${node.attrs?.sourceTable}.${node.attrs?.sourceField}`]
      : [];
  for (const copil of node.content ?? []) aici.push(...chipuri(copil));
  return aici;
}

function textul(node: JSONContent): string {
  if (node.type === 'text') return node.text ?? '';
  return (node.content ?? []).map(textul).join('\n');
}

describe('numărul contractului pe faţa cadrului', () => {
  const aleCadrului = chipuri(cvcCadruTemplate.body);

  it('cadrul foloseşte chip-ul de număr, nu puncte', () => {
    expect(aleCadrului).toContain('contract.contract_number');
  });

  it('cadrul tipăreşte şi data emiterii lângă număr', () => {
    expect(aleCadrului).toContain('contract.created_at');
  });

  it('nu mai există niciun rând de puncte de completat de mână', () => {
    // Şirul de puncte era singurul din şablon; dacă reapare, ceva a fost pus la
    // loc fără chip.
    const randuriPunctate = textul(cvcCadruTemplate.body)
      .split('\n')
      .filter((linie) => /\.{5,}/.test(linie));
    expect(randuriPunctate).toEqual([]);
  });

  it('anexa se referă la ACELAŞI număr, prin varianta ei „parent_"', () => {
    // Dacă vreodată una dintre cele două se schimbă fără cealaltă, pachetul
    // redevine contradictoriu — exact defectul reparat aici.
    expect(chipuri(anexaSpecTemplate.body)).toContain('contract.parent_number');
  });
});
