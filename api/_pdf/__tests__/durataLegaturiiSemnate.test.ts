import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTRACT_PDF_SIGNED_URL_TTL_SECONDS } from '../utils/signedUrl.js';

/**
 * Legătura semnată către un PDF de document e o cheie la purtător: cine are
 * adresa, are fișierul — fără cont, fără parolă. Iar fișierul conține CNP-ul
 * și domiciliul clientului.
 *
 * Ce apără testul ăsta: că cele două locuri care fabrică o astfel de cheie
 * pentru ACELAȘI fișier spun același număr. Nu e o preferință de stil —
 * înainte de reparație, generarea dădea o cheie de 4 ORE iar redeschiderea
 * una de 10 minute, pe același PDF. Nimeni n-avea cum să observe: cele două
 * cifre stau în fișiere diferite, în jumătăți diferite ale proiectului, și
 * nu se pot importa una pe alta (funcțiile din `api/` n-au voie să importe
 * din `src/` — fiecare import umflă funcția Vercel, iar planul are limită de
 * 12 funcții).
 *
 * De aceea testul CITEȘTE fișierul celeilalte jumătăți ca text, în loc să-l
 * importe. E singurul fir care leagă cele două cifre.
 */

const RADACINA = join(import.meta.dirname, '..', '..', '..');

function citeste(caleRelativa: string): string {
  return readFileSync(join(RADACINA, caleRelativa), 'utf8');
}

describe('durata legăturii semnate către PDF-ul unui document', () => {
  it('nu depășește 10 minute — e o cheie la purtător către un act cu CNP', () => {
    expect(CONTRACT_PDF_SIGNED_URL_TTL_SECONDS).toBeLessThanOrEqual(600);
  });

  it('e destul cât să apuci să deschizi fișierul', () => {
    // Un plafon prea mic ar fi la fel de rău în cealaltă direcție: linkul ar
    // expira în timp ce browserul încă descarcă.
    expect(CONTRACT_PDF_SIGNED_URL_TTL_SECONDS).toBeGreaterThanOrEqual(120);
  });

  it('aplicația cere ACEEAȘI durată la redeschidere ca serverul la generare', () => {
    const hook = citeste('src/hooks/useServerPdf.ts');
    const declaratia = hook.match(/const CONTRACT_PDF_SIGNED_URL_TTL_SECONDS\s*=\s*(\d+)\s*;/);
    expect(
      declaratia,
      'src/hooks/useServerPdf.ts nu mai declară CONTRACT_PDF_SIGNED_URL_TTL_SECONDS — ' +
        'dacă l-ai redenumit, actualizează și testul, altfel cele două durate se pot despărți din nou.'
    ).not.toBeNull();
    expect(Number(declaratia?.[1])).toBe(CONTRACT_PDF_SIGNED_URL_TTL_SECONDS);
  });

  it('nimeni nu mai strecoară o durată scrisă direct în cerere, pe găleata documentelor', () => {
    // Controlul negativ al acestui test: pune înapoi `4 * 60 * 60` în
    // `api/generate-pdf.ts` și testul trebuie să cadă aici, nu în altă parte.
    for (const cale of ['api/generate-pdf.ts', 'src/hooks/useServerPdf.ts']) {
      const sursa = citeste(cale);
      // Fiecare `createSignedUrl(...)` de pe `contract-files` trebuie să
      // primească NUMELE constantei, nu o cifră.
      // Apelul se poate întinde pe mai multe rânduri (are și un al treilea
      // argument, `{ download: … }`), deci nu-l tăiem la prima virgulă: luăm
      // tot până la capătul instrucțiunii.
      const inceputuri = [...sursa.matchAll(/createSignedUrl\(/g)].map((m) => m.index ?? 0);
      expect(inceputuri.length, `${cale}: nu am găsit niciun apel de semnare`).toBeGreaterThan(0);
      for (const i of inceputuri) {
        const sfarsit = sursa.indexOf(';', i);
        const apel = sursa.slice(i, sfarsit > i ? sfarsit : i + 200);
        expect(
          apel.includes('CONTRACT_PDF_SIGNED_URL_TTL_SECONDS'),
          `${cale}: „${apel.replace(/\s+/g, ' ').trim()}" folosește o durată scrisă direct. ` +
            'Folosește CONTRACT_PDF_SIGNED_URL_TTL_SECONDS, altfel cele două jumătăți se despart iar.'
        ).toBe(true);
      }
    }
  });
});
