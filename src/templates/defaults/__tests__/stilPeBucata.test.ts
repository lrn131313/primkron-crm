import { generateHTML } from '@tiptap/html';
import { describe, expect, it } from 'vitest';
import { buildEditorExtensions } from '@/components/contracts/document-editor/editorExtensions';
import { bold, jp, p, stil, text } from '../builders';

/**
 * Mărimea, culoarea, fontul și exponentul ajung chiar pe hârtie.
 *
 * # Ce se apără
 *
 * Un semn de formatare poate exista în șablon și să dispară pe drum, fără
 * nicio eroare: dacă extensia nu e înregistrată în `editorExtensions.ts`,
 * `generateHTML` pur și simplu nu-l scrie. Documentul iese, arată bine, doar
 * că e la 10 puncte în loc de 6. Nimic nu se plânge.
 *
 * Testele de aici trec `body_json`-ul prin EXACT drumul pe care merge și în
 * producție — `generateHTML(body, buildEditorExtensions())`, același apel pe
 * care îl face scriptul de însămânțare — și se uită la HTML-ul rezultat.
 *
 * # De ce contează compunerea
 *
 * Formularul național cere pe aceeași bucată de text și mărime, și înclinare,
 * și exponent. Semnele Tiptap se scriu fiecare separat, iar `mergeAttributes`
 * le lipește într-un singur `style`. Dacă lipirea aia s-ar strica, ultimul
 * semn l-ar șterge pe primul — și ai vedea doar exponentul, la mărimea
 * greșită.
 */

const html = (body: Record<string, unknown>) =>
  generateHTML({ type: 'doc', content: [body] }, buildEditorExtensions());

describe('stilul unei bucăți de text', () => {
  it('scrie mărimea în puncte', () => {
    expect(html(p(text('nota 1)', stil({ pt: 6 }))))).toContain('font-size: 6pt');
  });

  it('scrie culoarea cu diez', () => {
    expect(html(p(text('Marca:', stil({ culoare: '404040' }))))).toContain('color: #404040');
  });

  it('scrie familia de litere', () => {
    // ⚠️ Numele iese ÎN GHILIMELE: `font-family: &quot;Liberation Serif&quot;`.
    // Nu e ceva ce scriem noi — un nume de font din două cuvinte e pus în
    // ghilimele de însuși motorul de CSS, când `generateHTML` trece stilul
    // printr-un document. Contează fiindcă motorul de PDF caută numele ăsta
    // în `body_html` ca să știe dacă mai împachetează litera cu piciorușe
    // (`blocFonturi` în `api/_pdf/utils/template-engine.ts`). Căutarea e după
    // nume simplu, deci trece peste ghilimele — dar cine ar căuta după
    // „font-family: Liberation Serif" n-ar găsi nimic.
    const iesire = html(p(text('Subscrisa', stil({ font: 'Liberation Serif' }))));
    expect(iesire).toContain('font-family:');
    expect(iesire).toContain('Liberation Serif');
  });

  it('ridică exponentul fără eticheta <sup>', () => {
    // `<sup>` e stilizat diferit de browser, de Tailwind și de PDF — ar arăta
    // în trei feluri. Un `<span>` cu stil scris pe el arată la fel peste tot.
    const iesire = html(p(text('4', stil({ ridicat: true }))));
    expect(iesire).toContain('vertical-align: super');
    expect(iesire).not.toContain('<sup');
  });

  it('pune toate cele patru pe aceeași bucată, într-un singur stil', () => {
    const iesire = html(
      p(text('C.I.F', stil({ pt: 9, culoare: '404040', font: 'Liberation Serif' })))
    );
    const stiluri = iesire.match(/style="([^"]*)"/g) ?? [];
    expect(stiluri).toHaveLength(1);
    expect(stiluri[0]).toContain('font-size: 9pt');
    expect(stiluri[0]).toContain('color: #404040');
    expect(stiluri[0]).toContain('Liberation Serif');
  });

  it('se combină cu îngroșarea, nu o înlocuiește', () => {
    const iesire = html(p(text('RULAJ', [...bold, ...stil({ pt: 9 })])));
    expect(iesire).toContain('<strong>');
    expect(iesire).toContain('font-size: 9pt');
  });

  it('nu se ceartă cu alinierea și aliniatul paragrafului', () => {
    // Stilul stă pe bucata de text, alinierea pe paragraf — două straturi
    // diferite, deci amândouă trebuie să iasă.
    const iesire = html(jp(text('Prezentul act', stil({ pt: 8 }))));
    expect(iesire).toContain('text-align: justify');
    expect(iesire).toContain('font-size: 8pt');
  });

  it('o bucată fără stil nu primește niciun span', () => {
    expect(html(p(text('text simplu')))).not.toContain('<span');
  });
});
