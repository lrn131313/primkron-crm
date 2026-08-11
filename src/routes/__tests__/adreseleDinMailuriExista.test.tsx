import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { ReactElement } from 'react';
import { createRoutesFromElements, matchRoutes, type RouteObject } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ROUTES } from '@/lib/routes';
import { AdminRoutes } from '@/routes/AdminRoutes';
import { DealerRoutes } from '@/routes/DealerRoutes';

/**
 * Adresele pe care le trimitem prin e-mail chiar există în aplicaţie?
 *
 * ## Ce s-a văzut
 *
 * Omul apăsa „Am uitat parola", primea mailul, dădea clic — şi ajungea la
 * „404, pagina nu a fost găsită". La fel şi un angajat nou invitat de dealer:
 * mailul lui de „setează-ţi parola" ducea în acelaşi gol, deci nu-şi putea face
 * niciodată cont. (Măsurat live pe 11 aug 2026.)
 *
 * ## De ce
 *
 * Rutele aplicaţiei au fost trecute în română — `/reset-password` a devenit
 * `/resetare-parola`. Dar adresa din mail era scrisă separat, cu mâna, în trei
 * locuri diferite. Nimeni nu le-a schimbat, fiindcă nimic nu le lega de listă:
 * pentru verificatorul de tipuri (`tsc`) sunt simple şiruri de caractere, la fel
 * de valabile ca „abracadabra".
 *
 * ## Ce face testul
 *
 * Citeşte adresele DIN COD — nu dintr-o listă scrisă de mine, care ar putea
 * rămâne şi ea în urmă — şi le cere routerului adevărat să le potrivească.
 * Dacă mâine cineva redenumeşte o rută şi uită mailul, testul pică aici, nu
 * clientul în căsuţa lui poştală.
 *
 * E acelaşi tipar de eroare ca „lista de câmpuri scrisă de mână": două locuri
 * care trebuie să spună acelaşi lucru, fără nimic care să le ţină legate.
 */

const RADACINA = path.resolve(__dirname, '../../..');

/**
 * Scoate lista de rute din componenta de rutare, folosind chiar unealta
 * routerului. Aşa prinde şi rutele imbricate (`/setari` → `profil`), pe care o
 * căutare prin text le-ar rata.
 */
function ruteleDin(componenta: () => ReactElement): RouteObject[] {
  // Componentele astea n-au niciun cârlig (hook), deci se pot chema direct ca
  // pe o funcţie obişnuită, fără să randăm nimic.
  const arbore = componenta();
  const rutele = arbore.props.children as ReactElement; // <Routes>
  return createRoutesFromElements(rutele.props.children);
}

const RUTE_DEALER = ruteleDin(DealerRoutes);
const RUTE_ADMIN = ruteleDin(AdminRoutes);

/** Adevărat dacă adresa duce undeva anume — nu la ecranul „404". */
function exista(rute: RouteObject[], cale: string): boolean {
  const potriviri = matchRoutes(rute, cale);
  if (!potriviri || potriviri.length === 0) return false;
  // `*` prinde orice; e chiar ruta care randează „404".
  return potriviri[potriviri.length - 1].route.path !== '*';
}

/** Toate fişierele de cod dintr-un folder, în adâncime. */
function fisiereleDin(folder: string): string[] {
  const iesire: string[] = [];
  for (const intrare of readdirSync(folder, { withFileTypes: true })) {
    const cale = path.join(folder, intrare.name);
    if (intrare.isDirectory()) {
      // Testele şi copiile puse deoparte nu trimit mailuri nimănui.
      if (intrare.name === '__tests__' || intrare.name === 'node_modules') continue;
      if (intrare.name.startsWith('_')) continue;
      iesire.push(...fisiereleDin(cale));
    } else if (/\.(ts|tsx)$/.test(intrare.name) && !/\.test\.tsx?$/.test(intrare.name)) {
      iesire.push(cale);
    }
  }
  return iesire;
}

/**
 * Adresele scrise de mână în cod, aşa cum ajung ele în e-mailuri.
 *
 * Se caută `redirectTo:` şi `emailRedirectTo:` în tot codul aplicaţiei ŞI în
 * funcţiile de margine (`supabase/functions/`), care trimit invitaţiile — şi
 * care nu sunt verificate nici de `tsc`, nici de restul testelor.
 *
 * Lista NU e scrisă de mine. Dacă mâine apare un al patrulea loc care trimite
 * un mail, intră singur în probă.
 */
function adreseleDinMailuri(): Array<{ fisier: string; cale: string }> {
  const surse = [
    ...fisiereleDin(path.join(RADACINA, 'src')),
    ...fisiereleDin(path.join(RADACINA, 'supabase/functions')),
  ];

  /* Două forme: cu şablon (`${origin}/resetare-parola`) şi cu ghilimele
     simple ('/resetare-parola'). Partea dinaintea primei bare e adresa
     serverului — ea nu ne interesează, doar calea de după. */
  const cuSablon = /(?:email)?[Rr]edirectTo:\s*`\$\{[^}]*\}([^`]*)`/g;
  const cuGhilimele = /(?:email)?[Rr]edirectTo:\s*'(\/[^']*)'/g;

  const gasite: Array<{ fisier: string; cale: string }> = [];
  for (const fisier of surse) {
    const text = readFileSync(fisier, 'utf8');
    for (const tipar of [cuSablon, cuGhilimele]) {
      tipar.lastIndex = 0;
      let potrivire = tipar.exec(text);
      while (potrivire !== null) {
        const cale = potrivire[1].split('?')[0].split('#')[0];
        // O adresă cu o gaură în mijloc (`/x/${id}`) n-o putem verifica aşa.
        if (cale.startsWith('/') && !cale.includes('${')) {
          gasite.push({ fisier: path.relative(RADACINA, fisier), cale });
        }
        potrivire = tipar.exec(text);
      }
    }
  }
  return gasite;
}

describe('adresele din e-mailuri există în aplicaţie', () => {
  /* Control pozitiv: unealta chiar recunoaşte o rută adevărată... */
  it('recunoaşte o rută care există', () => {
    expect(exista(RUTE_DEALER, '/resetare-parola')).toBe(true);
    expect(exista(RUTE_DEALER, '/dashboard')).toBe(true);
    expect(exista(RUTE_DEALER, '/setari/profil')).toBe(true); // rută imbricată
    expect(exista(RUTE_ADMIN, '/administrare/dealeri')).toBe(true);
  });

  /* ...şi control negativ: dacă n-ar recunoaşte diferenţa, testul de mai jos
     ar trece degeaba, ca o alarmă care sună mereu verde. */
  it('nu recunoaşte o rută inventată', () => {
    expect(exista(RUTE_DEALER, '/pagina-care-nu-exista')).toBe(false);
    expect(exista(RUTE_ADMIN, '/pagina-care-nu-exista')).toBe(false);
  });

  /* 🟥 Exact bug-ul din 11 aug: adresa engleză a stat în mailurile deja
     trimise. Cine deschide mâine un mail de acum trei zile trebuie să ajungă
     tot la ecranul de parolă, nu la 404. */
  it('păstrează vie şi adresa engleză, din mailurile deja trimise', () => {
    expect(exista(RUTE_DEALER, '/reset-password')).toBe(true);
    expect(exista(RUTE_ADMIN, '/reset-password')).toBe(true);
    expect(exista(RUTE_DEALER, '/onboarding')).toBe(true);
  });

  it('fiecare adresă de mail din cod duce undeva, pe amândouă domeniile', () => {
    const adrese = adreseleDinMailuri();
    // Dacă n-am găsit nimic, căutarea s-a rupt — nu înseamnă „totul e bine".
    expect(adrese.length).toBeGreaterThan(0);

    const rupte = adrese.filter(
      ({ cale }) => !exista(RUTE_DEALER, cale) || !exista(RUTE_ADMIN, cale)
    );
    expect(rupte.map((r) => `${r.fisier} → ${r.cale}`)).toEqual([]);
  });

  it('fiecare adresă fixă din ROUTES duce undeva', () => {
    // `ROUTES` amestecă adrese fixe cu funcţii care primesc un id; aici ne
    // interesează doar cele fixe, singurele care se pot verifica întregi.
    const perechi = Object.entries(ROUTES) as Array<[string, unknown]>;
    const fixe = perechi.filter(
      (pereche): pereche is [string, string] => typeof pereche[1] === 'string'
    );
    const rupte = fixe.filter(
      ([, cale]) => !exista(RUTE_DEALER, cale) && !exista(RUTE_ADMIN, cale)
    );
    expect(rupte.map(([nume, cale]) => `ROUTES.${nume} → ${cale}`)).toEqual([]);
  });
});
