import type { JSONContent } from '@tiptap/core';
import { describe, expect, it } from 'vitest';
import { pvrTemplate } from '@/templates/defaults/pvr';

/**
 * Un act nu poate spune două date pentru același eveniment.
 *
 * Procesul-verbal vorbește o singură dată despre o singură predare, dar avea
 * două date scrise în el: sus „Încheiat azi «data de azi»" și jos „Predarea
 * s-a efectuat azi «data aleasă în formular»". Cât timp cineva îl deschidea
 * chiar în ziua semnării, cele două se potriveau din întâmplare. A doua zi,
 * actul se contrazicea singur.
 *
 * „Data de azi" nu are ce căuta pe un act: se schimbă singură, în fiecare zi,
 * fără ca cineva să scrie ceva.
 */

function chipuri(node: JSONContent): string[] {
  const aici =
    node.type === 'contractVariable'
      ? [`${node.attrs?.sourceTable}.${node.attrs?.sourceField}`]
      : [];
  for (const copil of node.content ?? []) aici.push(...chipuri(copil));
  return aici;
}

describe('data de pe procesul-verbal', () => {
  const alePvr = chipuri(pvrTemplate.body);

  it('nu se schimbă singură de la o zi la alta', () => {
    expect(alePvr).not.toContain('contract.today');
  });

  it('e aceeași în ambele locuri unde se vorbește despre predare', () => {
    // Două apariții — „Încheiat azi" și „Predarea s-a efectuat azi" — ambele
    // din același câmp, deci nu pot diverge.
    expect(alePvr.filter((c) => c === 'contract.signed_date')).toHaveLength(2);
  });
});
