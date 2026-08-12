import { describe, expect, it } from 'vitest';

import { LINK_CONT, LINK_PRETURI, linkPlata } from '@/lib/marketingLinks';

/**
 * Drumul dintre un dealer blocat şi banii lui.
 *
 * Linkurile astea stau pe ecranul „abonamentul a expirat" — adică exact pe
 * singurul drum lăsat deschis cuiva care vrea să plătească. S-au stricat deja
 * o dată, toate cinci odată, şi duceau la 404 (măsurat 6 aug 2026).
 *
 * 🟥 Planurile au DOUĂ nume: în bază `basic|premium|enterprise`, pe site
 * `silver|gold|platinum`. Traducerea greşită duce omul să plătească ALT plan
 * decât avea — sau la o pagină inexistentă.
 */
describe('linkPlata — direct la plata planului pe care îl avea', () => {
  it.each([
    ['basic', 'silver'],
    ['premium', 'gold'],
    ['enterprise', 'platinum'],
  ])('planul din bază „%s" duce la plata pentru „%s"', (codCrm, cheieSite) => {
    expect(linkPlata(codCrm)).toBe(`https://primkron.ro/plata?plan=${cheieSite}`);
  });

  /* Fără plan cunoscut nu ghicim: mai bine o alegere în plus decât un link
     către planul greşit, care i-ar lua alţi bani decât cei aşteptaţi. */
  it.each([
    null,
    undefined,
    '',
    'saas_admin',
    'ceva-inventat',
  ])('planul „%s" cade pe lista de planuri, nu ghiceşte', (cod) => {
    expect(linkPlata(cod)).toBe(LINK_PRETURI);
  });

  it('lista de planuri e adresa românească, nu cea veche', () => {
    expect(LINK_PRETURI).toBe('https://primkron.ro/planuri');
  });

  /* Toate linkurile trebuie să ajungă pe site-ul de prezentare — acolo e casa
     de marcat. Un link relativ ar rămâne în CRM, unde omul tocmai a fost oprit. */
  it('toate linkurile ies din aplicaţie spre site', () => {
    for (const link of [LINK_PRETURI, LINK_CONT, linkPlata('premium'), linkPlata(null)]) {
      expect(link.startsWith('https://primkron.ro/')).toBe(true);
    }
  });

  /* Contul de pe site: acolo stau facturile de abonament şi — din ziua 14 fără
     abonament — arhiva datelor. Ruta e românească, ca toate celelalte; un
     `/account` inventat ar da 404 fix omului care şi-a pierdut accesul. */
  it('contul de pe site e adresa românească', () => {
    expect(LINK_CONT).toBe('https://primkron.ro/cont');
  });
});
