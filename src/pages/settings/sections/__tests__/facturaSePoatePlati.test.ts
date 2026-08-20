import { describe, expect, it } from 'vitest';

import { facturaSePoatePlati } from '@/pages/settings/sections/PlanSection';

/**
 * Butonul „Plătește" apare doar unde chiar mai e ceva de plătit.
 *
 * # Ce se vedea
 *
 * În „Setări → Plan", fiecare rând din lista de facturi avea acelaşi link palid:
 * „Vezi". Şi pentru o factură achitată acum trei luni, şi pentru una neplătită
 * căreia îi expiră scadenţa mâine. Dealerului căruia îi picase cardul i se
 * spunea, într-o etichetă portocalie, că mai are cinci zile — şi nu avea niciun
 * loc vizibil în care să plătească.
 *
 * # De ce cele două stări, şi nu doar `open`
 *
 * `open` = Stripe a emis factura şi aşteaptă banii.
 * `uncollectible` = Stripe a renunţat să mai reîncerce singur — dar omul TOT
 * poate plăti din pagina lui. E chiar cazul în care butonul contează cel mai
 * mult: nimeni nu mai încearcă în locul lui.
 */

describe('cui i se arată butonul de plată', () => {
  it.each([
    ['open', true],
    ['uncollectible', true],
    ['paid', false],
    ['draft', false],
    ['void', false],
    [null, false],
  ])('„%s" → buton de plată: %s', (stare, asteptat) => {
    expect(facturaSePoatePlati(stare as never)).toBe(asteptat);
  });
});
