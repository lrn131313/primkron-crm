import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * De unde au voie să fie chemate funcţiile de margine (edge functions).
 *
 * ## Ce a fost aici înainte
 *
 * 🟥 Două fişiere de test — `edge-functions.test.ts` (28 de teste) şi
 * `auth-security.test.ts` (21) — care îşi scriau ÎN ELE o listă de origini
 * permise şi o funcţie `getAllowedOrigin` proprie, apoi verificau că propria
 * funcţie face ce zice. Scria negru pe alb în capul fişierului: *„Edge Functions
 * run in Deno and cannot be imported in Node/Vitest directly, so we replicate
 * the pure logic here."*
 *
 * 49 de bifе verzi care n-atingeau nici măcar un caracter din funcţiile
 * adevărate. Dacă cineva punea `'*'` în allowlist-ul real, testele rămâneau
 * verzi. Mai rău: existenţa lor arăta ca o acoperire, deci nimeni nu se uita.
 * Vezi [[feedback_functiile_de_margine_nu_erau_probate]].
 *
 * ## Ce face acum
 *
 * CITEŞTE fişierele reale din `supabase/functions/*` şi verifică listele lor.
 * E aceeaşi unealtă folosită deja în `saleStatus.test.ts` şi în probele de
 * facturi: când codul nu se poate importa, se citeşte.
 *
 * ## Ce NU cere
 *
 * Nu cere ca toate funcţiile să aibă aceeaşi listă. Măsurat pe 15 aug 2026:
 * `monitor-status` şi `monitor-widgets` primesc DOAR de pe admin, şi e corect —
 * sunt panouri de administrare, iar o listă mai îngustă e mai sigură, nu o
 * scăpare. Se cere doar minimul comun, plus interdicţia lucrurilor periculoase.
 */

const RADACINA = join(process.cwd(), 'supabase/functions');

/** Fiecare funcţie de margine care are o listă de origini, cu lista ei. */
function listeleReale(): Array<{ functie: string; origini: string[] }> {
  const gasite: Array<{ functie: string; origini: string[] }> = [];
  for (const nume of readdirSync(RADACINA).sort()) {
    const fisier = join(RADACINA, nume, 'index.ts');
    if (!existsSync(fisier)) continue;
    const cod = readFileSync(fisier, 'utf8');
    const bloc = cod.match(/ALLOWED_ORIGINS\s*=\s*\[([\s\S]*?)\]/);
    if (!bloc) continue;
    gasite.push({ functie: nume, origini: [...bloc[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) });
  }
  return gasite;
}

const LISTE = listeleReale();

/** Fără astea, panoul de administrare nu poate chema nimic. */
const MINIM_COMUN = ['https://admin.primkron.ro', 'http://admin.localhost:8080'];

describe('originile funcţiilor de margine', () => {
  /* Control negativ: dacă citirea ar da greş (mutat directorul, schimbat
     numele constantei), toate probele de mai jos ar trece pe gol. */
  it('probele chiar au ce citi', () => {
    expect(LISTE.length).toBeGreaterThanOrEqual(15);
    for (const { origini } of LISTE) expect(origini.length).toBeGreaterThan(0);
  });

  it('fiecare funcţie primeşte de pe panoul de administrare', () => {
    const fara = LISTE.filter(({ origini }) => MINIM_COMUN.some((o) => !origini.includes(o))).map(
      (l) => l.functie
    );
    expect(fara).toEqual([]);
  });

  /* 🟥 Steaua înseamnă „de oriunde de pe internet". Într-o funcţie care are
     cheia de server în mână, e uşa deschisă. */
  it('nicio funcţie nu primeşte de oriunde', () => {
    const cuStea = LISTE.filter(({ origini }) => origini.includes('*')).map((l) => l.functie);
    expect(cuStea).toEqual([]);
  });

  /* Orice origine nouă e o decizie, nu o scăpare de tastatură. Lista de mai jos
     e cea măsurată pe 15 aug 2026; o adresă în plus trebuie adăugată ŞI aici,
     ceea ce face pe cineva s-o citească măcar o dată. */
  const CUNOSCUTE = new Set([
    'https://app.primkron.ro',
    'https://admin.primkron.ro',
    'https://primkron.ro',
    'https://www.primkron.ro',
    'http://localhost:8080',
    'http://localhost:8081',
    'http://localhost:5173',
    'http://admin.localhost:8080',
  ]);

  it('nu s-a strecurat nicio adresă necunoscută', () => {
    const straine: Array<[string, string]> = [];
    for (const { functie, origini } of LISTE) {
      for (const o of origini) if (!CUNOSCUTE.has(o)) straine.push([functie, o]);
    }
    expect(straine).toEqual([]);
  });

  /* Producţia se scrie cu `https`. Un `http://` pe un domeniu adevărat ar
     însemna că răspunsul poate fi citit pe drum. */
  it('domeniile de producţie sunt toate pe https', () => {
    const nesigure: Array<[string, string]> = [];
    for (const { functie, origini } of LISTE) {
      for (const o of origini) {
        if (o.startsWith('http://') && !o.includes('localhost')) nesigure.push([functie, o]);
      }
    }
    expect(nesigure).toEqual([]);
  });
});
