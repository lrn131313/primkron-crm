import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Fișa tehnică a mașinii e un act pe care îl vede CLIENTUL.
 *
 * # Ce s-a găsit
 *
 * Două lucruri, în același fișier, și al doilea îl ascundea pe primul:
 *
 * **1. Fișa nu se putea genera deloc.** Interogarea cerea coloana
 * `cars.price_eur`, ștearsă în martie 2026 prin
 * `20260330200000_drop_car_price_eur_exchange_rate.sql`. Măsurat pe proiectul
 * viu: `HTTP 400`, `42703 column cars.price_eur does not exist`. Codul face
 * `if (error) throw`, deci fiecare încercare de a trimite fișa unui client se
 * termina cu eroare.
 *
 * **2. Fișa tipărea PREȚUL DE ACHIZIȚIE al dealerului.** Șablonul scria
 * „Pret: … EUR / … RON", iar partea în lei venea din `cars.price_ron` —
 * rubrica pe care dealerul o completează la „**Preț Achiziție (RON) \*"**,
 * adică exact cât a dat el pe mașină. `cars.total_cost` e generat din ea plus
 * costurile, deci nu e o a doua etichetă de preț: e temelia costului.
 *
 * Fișa se împarte printr-un link public (`ShareCarDialog`). Un client care își
 * deschidea fișa ar fi văzut cu cât a cumpărat dealerul mașina și ar fi calculat
 * adaosul din două cifre puse una lângă alta. Eroarea de la punctul 1 e singurul
 * motiv pentru care nu s-a întâmplat.
 *
 * # Ce se tipărește acum
 *
 * Doar `cars.list_price` — „Preț Vânzare", prețul cerut clientului. Nicio
 * cifră de cost nu iese din interogare, deci nu poate ajunge nici în șablon,
 * nici în datele trimise spre randare.
 *
 * # De ce testul citește fișierele ca text
 *
 * `tsc` nu știe care coloană există în bază și nu citește deloc un `.html` de
 * Handlebars. Poarta care ține costul afară din fișa clientului trebuie să se
 * uite la ce e scris acolo.
 */

const RADACINA = path.resolve(__dirname, '../../../..');
const citeste = (relativ: string) => readFileSync(path.join(RADACINA, relativ), 'utf-8');

/**
 * Comentariile se scot înainte de verificare. Fișierele ASTEA explică în proză
 * de ce nu se tipărește prețul de achiziție, deci menționează chiar numele pe
 * care îl interzicem — iar o căutare oarbă ar cădea pe propria explicație.
 */
const faraComentarii = (sursa: string) =>
  sursa
    .replace(/\/\*[\s\S]*?\*\//g, '') // bloc /* … */ (inclusiv JSDoc)
    .replace(/\/\/[^\n]*/g, '') // linie //
    .replace(/\{\{!--[\s\S]*?--\}\}/g, ''); // Handlebars {{!-- … --}}

const FETCH = faraComentarii(citeste('api/_pdf/data/fetchCarShareData.ts'));
const SABLON = faraComentarii(citeste('api/_pdf/templates/car/car-share.html'));

/** Rubrici care descriu ce a PLĂTIT dealerul. Niciuna n-are ce căuta pe fișă. */
const CIFRE_DE_COST = ['price_ron', 'total_cost', 'cost_transport', 'cost_reconditioning'];

describe('fișa tehnică a mașinii', () => {
  it('nu mai cere `price_eur` — coloana e ștearsă din martie 2026', () => {
    // Interogarea pica cu 42703, deci fișa nu se genera niciodată.
    expect(FETCH).not.toContain('price_eur');
    expect(SABLON).not.toContain('price_eur');
  });

  it('cere prețul de vânzare, care e ce vede clientul', () => {
    expect(FETCH).toContain('list_price');
    expect(SABLON).toContain('car.list_price');
  });

  it.each(CIFRE_DE_COST)('nu scoate din bază `%s` — e cifră de cost', (coloana) => {
    expect(FETCH, `${coloana} nu are ce căuta în fișa clientului`).not.toContain(coloana);
  });

  it.each(CIFRE_DE_COST)('nu tipărește `%s` pe fișă', (coloana) => {
    expect(SABLON, `${coloana} nu are ce căuta în fișa clientului`).not.toContain(coloana);
  });
});
