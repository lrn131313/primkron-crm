import { describe, expect, it } from 'vitest';
import { doarAleSarcinilorSterse } from '../fisiereDeScos';

/**
 * Filtrul care hotărăște ce fișiere pleacă la ștergerea sarcinilor.
 *
 * ## De ce e nevoie de el tocmai aici
 *
 * La mașini, clienți sau vânzări, funcția din bază face și ștergerea, deci știe
 * exact ce a plecat. La sarcini nu se poate: dreptul de ștergere nu e „firma
 * ta", ci „ce-ai făcut TU, sau ești patronul". O funcție care ar șterge ar rula
 * ca proprietarul bazei și ar ocoli regula — deci ștergerea rămâne sub RLS, care
 * judecă rând cu rând, iar din zece sarcini cerute pot pleca doar trei.
 *
 * ## Ce se strică dacă filtrul e greșit, în ambele feluri
 *
 * **Prea larg** — se șterg fișierele unor sarcini care AU RĂMAS în listă. Omul
 * deschide sarcina colegului și găsește o anexă care nu se mai descarcă. Ăsta e
 * cel mai rău: distruge date pe care nimeni n-a cerut să le distrugă.
 *
 * **Prea îngust** — fișierul rămâne în depozit, exact bugul de reparat.
 *
 * De asta proba centrală e ștergerea PARȚIALĂ.
 */

const FISIERE = [
  { sarcina: 'a', galeata: 'task-attachments', cale: 'firma/a/poza.png' },
  { sarcina: 'b', galeata: 'task-attachments', cale: 'firma/b/scan.jpg' },
  { sarcina: 'c', galeata: 'task-attachments', cale: 'firma/c/act.pdf' },
];

describe('doarAleSarcinilorSterse', () => {
  it('🟥 la ștergere PARȚIALĂ lasă în pace fișierele sarcinilor rămase', () => {
    // S-au cerut trei, RLS a lăsat doar două: „c" e a colegului și a rămas.
    expect(doarAleSarcinilorSterse(FISIERE, ['a', 'b'])).toEqual([
      { galeata: 'task-attachments', cale: 'firma/a/poza.png' },
      { galeata: 'task-attachments', cale: 'firma/b/scan.jpg' },
    ]);
  });

  it('nu scoate nimic când n-a plecat nicio sarcină', () => {
    expect(doarAleSarcinilorSterse(FISIERE, [])).toEqual([]);
  });

  it('le ia pe toate când au plecat toate', () => {
    expect(doarAleSarcinilorSterse(FISIERE, ['a', 'b', 'c'])).toHaveLength(3);
  });

  it('ignoră un id șters care n-are niciun fișier', () => {
    expect(doarAleSarcinilorSterse(FISIERE, ['a', 'sarcina-fara-anexe'])).toEqual([
      { galeata: 'task-attachments', cale: 'firma/a/poza.png' },
    ]);
  });

  it('sare peste rândurile schiloade în loc să crape', () => {
    const stricate = [
      null,
      'nu e obiect',
      { sarcina: 'a' }, // fără găleată și cale
      { galeata: 'g', cale: 'c' }, // fără sarcină — nu se poate potrivi cu nimic
      { sarcina: 'a', galeata: '', cale: 'gol.png' },
      { sarcina: 'a', galeata: 'task-attachments', cale: 'firma/a/bun.png' },
    ];
    expect(doarAleSarcinilorSterse(stricate, ['a'])).toEqual([
      { galeata: 'task-attachments', cale: 'firma/a/bun.png' },
    ]);
  });

  it('întoarce listă goală când baza n-a răspuns cu o listă', () => {
    for (const nimic of [null, undefined, 'eroare', { fisiere: [] }, 42]) {
      expect(doarAleSarcinilorSterse(nimic, ['a'])).toEqual([]);
    }
  });
});
