import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Fereastra prin care dealerul îşi vede propria factură de abonament.
 *
 * ## Ce se vedea
 *
 * Actul fiscal pe care PRIMKRON i-l emite dealerului e scris pe firma PRIMKRON
 * ca emitent. Regula de acces a facturilor cere ca firma de pe rând să fie a
 * ta — deci dealerul era oprit la uşă pe propriul lui act, iar în aplicaţie nu
 * exista niciun loc din care contabilul lui să-l ia.
 *
 * ## Ce ţine proba
 *
 * Nu că fereastra există, ci că e o FEREASTRĂ, nu o uşă:
 *
 *  - se uită doar prin `_facturile_de_abonament_ale_firmei()`, niciodată direct
 *    în masa de facturi;
 *  - fereastra aia rămâne închisă pentru oricine are cont (`authenticated`);
 *  - cere rolul de patron ÎN BAZĂ, nu doar pe ecran;
 *  - dă pe nume doar câmpurile pe care le desenează şablonul — o coloană nouă
 *    de casă (cine a emis-o, calea XML-ului, mesajele de la ANAF) nu ajunge la
 *    dealer doar fiindcă a apărut.
 *
 * Comparaţie: îi dai chiriaşului o fereastră spre dosarul tău, nu cheia de la
 * dulap. Iar geamul e tăiat exact pe hârtia lui.
 */

const MIGRARI = path.resolve(__dirname, '../../../..', 'supabase/migrations');
const migrari = readdirSync(MIGRARI)
  .filter((f) => f.endsWith('.sql'))
  .sort();
const citeste = (f: string) => readFileSync(path.join(MIGRARI, f), 'utf8');

/** Comentariile se taie întâi: paza să se sperie de hoţ, nu de descrierea lui. */
const faraComentarii = (sql: string) =>
  sql
    .split('\n')
    .map((r) => r.replace(/--.*$/, ''))
    .join('\n');

/**
 * Ultima migrare care REscrie funcţia — celelalte sunt istorie.
 *
 * 🟥 Alegerea se face pe codul FĂRĂ comentarii. Altfel o migrare care doar
 * POMENEŞTE `function public.factura_mea_de_abonament(` într-o notă devine
 * „migrarea vie", iar toate probele de mai jos ar audita fişierul greşit —
 * aceeaşi clasă cu paza care se sperie de descrierea hoţului, doar că aici
 * alege ea singură pe cine să păzească.
 */
function migrareaVie(simbol: string): string {
  const gasite = migrari.filter((f) =>
    new RegExp(`function\\s+public\\.${simbol}\\s*\\(`, 'i').test(faraComentarii(citeste(f)))
  );
  if (gasite.length === 0) throw new Error(`\`${simbol}\` nu apare în nicio migrare`);
  return citeste(gasite[gasite.length - 1]);
}

/** Corpul unei singure funcţii din migrare, ca să nu-i citim vecinii. */
function corpul(simbol: string): string {
  const text = faraComentarii(migrareaVie(simbol));
  const start = text.search(new RegExp(`function\\s+public\\.${simbol}\\s*\\(`, 'i'));
  const rest = text.slice(start);
  const capat = rest.indexOf('$function$;');
  return rest.slice(0, capat === -1 ? undefined : capat);
}

const LISTA = 'facturile_mele_de_abonament';
const FOAIA = 'factura_mea_de_abonament';
const FEREASTRA = '_facturile_de_abonament_ale_firmei';

describe('cine are voie', () => {
  for (const simbol of [LISTA, FOAIA]) {
    it(`\`${simbol}\` cere rolul de patron ÎN BAZĂ`, () => {
      const cod = faraComentarii(corpul(simbol));
      expect(cod).toContain('can_manage_users(auth.uid())');
      expect(cod).toContain("errcode = '42501'");
    });
  }

  it('🟥 fereastra internă rămâne închisă pentru oricine are cont', () => {
    /* `authenticated` primeşte EXECUTE din regulile implicite Supabase —
       măsurat `true` înainte de revoke. Santinela de la `CREATE FUNCTION`
       închide doar `anon`, deci restul se scrie aici, cu mâna. */
    const sql = faraComentarii(migrareaVie(FEREASTRA));
    expect(sql).toMatch(
      new RegExp(
        `revoke\\s+all\\s+on\\s+function\\s+public\\.${FEREASTRA}\\(\\)[^;]*authenticated`,
        'i'
      )
    );
  });

  it('🟥 nicio migrare nu deschide ceva pentru `anon`', () => {
    /* Regula proiectului: funcţiile noi pornesc ÎNCHISE pentru `anon`, iar un
       `GRANT … TO anon` ar fi oricum luat înapoi la următoarea recreare. */
    const sql = faraComentarii(migrareaVie(FOAIA));
    expect(sql).not.toMatch(/grant[\s\S]{0,80}\banon\b/i);
  });
});

describe('se uită prin fereastră, nu în dulap', () => {
  for (const simbol of [LISTA, FOAIA]) {
    it(`\`${simbol}\` nu citeşte direct din masa de facturi`, () => {
      const cod = faraComentarii(corpul(simbol));
      expect(cod).toContain(`public.${FEREASTRA}()`);
      expect(cod).not.toMatch(/from\s+public\.invoices\b/i);
    });
  }

  it('🟥 fereastra nu arată ce nu e încă act', () => {
    /* Numărul din serie se taie ABIA la sfârşitul emiterii; până atunci
       factura poartă `DRAFT-<uuid>`, pus doar ca să satisfacă un `NOT NULL`.
       O foaie A4 cu „Seria PK nr. DRAFT-687f…" sub tot subsolul legal e un
       formular necompletat fotocopiat cu tot cu ştampilă. */
    expect(faraComentarii(corpul(FEREASTRA))).toContain('are_numar_fiscal(f.invoice_number)');
  });

  it('🟥 tiparul numărului provizoriu e ACELAŞI în bază şi în cod', () => {
    /* Era scris de mână în trei locuri; ăsta e al patrulea. Dacă se schimbă
       unul singur, o ciornă trece printr-o poartă şi e oprită de cealaltă. */
    const sql = faraComentarii(migrareaVie('are_numar_fiscal'));
    const ts = readFileSync(path.resolve(__dirname, '../..', 'invoices/numarFactura.ts'), 'utf8');
    const tiparTs = ts.match(/NUMAR_PROVIZORIU\s*=\s*\/\^\((.+?)\)-\//);
    expect(tiparTs, 'nu am găsit tiparul în numarFactura.ts').not.toBeNull();
    expect(sql).toContain(`^(${tiparTs?.[1]})-`);
  });

  it('🟥 fereastra se leagă şi de CUI, nu doar de abonament', () => {
    /* La ştergerea la 90 de zile abonamentul pleacă în cascadă şi
       `invoices.subscription_id` se goleşte. Doar pe legătura aia, actul ar
       dispărea de pe ecranul omului. CUI-ul e îngheţat pe hârtie. */
    const cod = faraComentarii(corpul(FEREASTRA));
    expect(cod).toContain('subscription_id');
    expect(cod).toContain('cui_cifre(f.customer_cui)');
    expect(cod).toContain('is_platform');
  });
});

describe('factura_mea_arata_ce_deseneaza_sablonul', () => {
  const cod = faraComentarii(corpul(FOAIA));

  const SABLON = readFileSync(
    path.resolve(__dirname, '../../..', 'components/admin/SablonFacturaAbonament.tsx'),
    'utf8'
  );

  /** Câmpurile pe care foaia chiar le desenează: `factura.<ceva>`. */
  const desenate = [...new Set([...SABLON.matchAll(/\bfactura\.([a-z_]+)/g)].map((m) => m[1]))];

  it('şablonul chiar citeşte câmpuri (altfel proba de mai jos e pe gol)', () => {
    expect(desenate.length).toBeGreaterThan(15);
  });

  it('🟥 fiecare câmp desenat e dat pe nume de RPC — altfel foaia iese goală', () => {
    const lipsa = desenate.filter((c) => !cod.includes(`'${c}'`));
    expect(lipsa).toEqual([]);
  });

  it('🟥 nu se dă rândul întreg: câmpurile de casă nu ies din bază', () => {
    expect(cod).not.toContain('to_jsonb(v_f)');
    for (const intern of [
      'created_by',
      'xml_storage_path',
      'anaf_error_message',
      'anaf_index_incarcare',
      'stripe_invoice_id',
      'series_id',
      'customer_cnp',
    ]) {
      expect(cod).not.toContain(`'${intern}'`);
    }
  });
});
