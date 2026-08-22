import type { ReactElement } from 'react';
import { createRoutesFromElements, matchRoutes, type RouteObject } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { NAV_ITEMS } from '@/pages/settings/SettingsSidebar';
import { DealerRoutes } from '@/routes/DealerRoutes';

/**
 * Un agent poate ajunge la ecranele care sunt „doar ale patronului"?
 *
 * ## Ce se vedea
 *
 * În meniul de Setări, „Firmă" apare doar la patron — agentul nu vede butonul.
 * Dar butonul nu e o încuietoare, e doar un buton care lipseşte. Un agent care
 * scria cu mâna adresa `/setari/firma/editeaza` în bara browserului ajungea pe
 * formularul complet al firmei: CUI, IBAN-uri, seria şi numărul buletinului
 * reprezentantului. Date personale ale altcuiva.
 *
 * ## De ce
 *
 * Paza pentru Setări stă în `SettingsLayout` şi se aplică tuturor adreselor de
 * sub `/setari`. Formularul de editare a firmei e însă un ecran pe tot ecranul,
 * scos DINADINS din acel înveliş (`DealerRoutes.tsx`, „Settings sub-pages
 * outside SettingsLayout"). Scos din înveliş înseamnă şi scos de sub pază —
 * nimeni n-a observat, fiindcă paza nu se vede nicăieri în codul rutei.
 *
 * Comparaţie: ai o uşă cu cheie la intrarea în birou, dar ai mutat un birou pe
 * hol „ca să aibă mai mult loc". Uşa e tot încuiată. Biroul nu mai e după ea.
 *
 * ## Ce face proba
 *
 * Lista adreselor „doar ale patronului" NU e scrisă de mine: se ia din
 * `NAV_ITEMS` (meniul de Setări), acolo unde trăieşte deja adevărul. Apoi se
 * plimbă prin ARBORELE REAL de rute şi cere ca fiecare adresă care începe cu un
 * astfel de prefix să treacă printr-o pază.
 *
 * Aşa, dacă mâine cineva mai scoate un ecran din înveliş, proba pică aici — nu
 * agentul curios peste datele patronului.
 */

/** Rolurile care au voie la ecranele patronului. */
const ROLURI_DE_PATRON = ['owner', 'saas_admin'];

function ruteleDin(componenta: () => ReactElement): RouteObject[] {
  // Componenta n-are niciun cârlig (hook), deci se poate chema ca o funcţie.
  const arbore = componenta();
  const rutele = arbore.props.children as ReactElement; // <Routes>
  return createRoutesFromElements(rutele.props.children);
}

const RUTE_DEALER = ruteleDin(DealerRoutes);

/** Prefixele „doar ale patronului", luate din meniu, nu scrise de mână. */
const PREFIXE_DE_PATRON = NAV_ITEMS.filter((i) => i.ownerOnly).map((i) => i.path);

/** Toate adresele complete din arbore (fără cele cu gaură: `:id`, `*`). */
function adreseleDin(rute: RouteObject[], parinte = ''): string[] {
  const gasite: string[] = [];
  for (const ruta of rute) {
    const bucata = ruta.path ?? '';
    const cale = bucata.startsWith('/')
      ? bucata
      : bucata
        ? `${parinte.replace(/\/$/, '')}/${bucata}`
        : parinte;
    if (cale && !cale.includes(':') && !cale.includes('*')) gasite.push(cale);
    if (ruta.children) gasite.push(...adreseleDin(ruta.children, cale));
  }
  return gasite;
}

/**
 * Adresa asta trece printr-o pază care ţine agentul afară?
 *
 * Două feluri de pază sunt bune:
 *  - `ProtectedRoute` cu o listă de roluri din care lipseşte „agent";
 *  - învelişul `/setari` (`SettingsLayout`), care îşi face singur redirecţia
 *    pentru adresele „doar ale patronului". Nu-l putem recunoaşte după tip
 *    (e încărcat leneş, `lazy`), dar îl recunoaştem după adresă.
 */
function ePazita(cale: string): boolean {
  const potriviri = matchRoutes(RUTE_DEALER, cale) ?? [];
  return potriviri.some((p) => {
    if (p.route.path === '/setari') return true;
    const element = p.route.element as ReactElement | undefined;
    if (!element || element.type !== ProtectedRoute) return false;
    const roluri = (element.props as { allowedRoles?: string[] }).allowedRoles;
    return Array.isArray(roluri) && roluri.every((r) => ROLURI_DE_PATRON.includes(r));
  });
}

describe('ecranele „doar ale patronului" chiar sunt încuiate', () => {
  it('meniul chiar are ecrane doar ale patronului (altfel proba n-ar verifica nimic)', () => {
    expect(PREFIXE_DE_PATRON.length).toBeGreaterThan(0);
    expect(PREFIXE_DE_PATRON).toContain('/setari/firma');
  });

  it('🟥 nicio adresă de sub un prefix de patron nu e lăsată fără pază', () => {
    const deSubPrefix = adreseleDin(RUTE_DEALER).filter((cale) =>
      PREFIXE_DE_PATRON.some((p) => cale === p || cale.startsWith(`${p}/`))
    );

    // Dacă filtrul nu prinde nimic, proba a devenit un „da" pe gratis.
    expect(deSubPrefix.length).toBeGreaterThan(0);

    const nepazite = deSubPrefix.filter((cale) => !ePazita(cale));
    expect(nepazite).toEqual([]);
  });

  it('formularul firmei, scos din învelişul Setări, e totuşi încuiat', () => {
    expect(ePazita('/setari/firma/editeaza')).toBe(true);
  });

  it('control negativ: o adresă deschisă tuturor NU trece drept păzită', () => {
    // „Profil" e a tuturor — dacă `ePazita` ar răspunde „da" şi aici, ar
    // însemna că recunoaşte greşit paza şi toată proba ar fi decorativă.
    const element = matchRoutes(RUTE_DEALER, '/setari/profil')?.some((p) => {
      const el = p.route.element as ReactElement | undefined;
      if (!el || el.type !== ProtectedRoute) return false;
      const roluri = (el.props as { allowedRoles?: string[] }).allowedRoles;
      return Array.isArray(roluri) && roluri.every((r) => ROLURI_DE_PATRON.includes(r));
    });
    expect(element).toBe(false);
  });
});
