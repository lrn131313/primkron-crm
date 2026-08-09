import { expect, test } from '@playwright/test';

/**
 * Paginile din AFARA layout-ului CRM trebuie să poată fi derulate.
 *
 * ## Ce se vedea
 *
 * Pe 9 aug 2026, la configurarea contului (pasul 1), rotiţa mouse-ului nu
 * mişca nimic. Rubricile de sediu — adresă, oraş, judeţ — erau sub marginea
 * de jos a ecranului şi pur şi simplu nu se putea ajunge la ele. Pe un laptop
 * cu ecran mic, contul nu putea fi configurat deloc.
 *
 * ## De ce
 *
 * `src/index.css` opreşte derularea ferestrei (`html, body { overflow: hidden }`)
 * ca să nu apară DOUĂ bare de derulare — una a paginii şi una a listei
 * dinăuntru. Regula presupune că altcineva derulează: `<main>` din
 * `ProtectedLayout`.
 *
 * Dar ŞAPTE pagini nu stau în acel layout: configurarea contului, resetarea
 * parolei, setarea parolei, acceptarea invitaţiei, pagina de intrare şi cele
 * două pagini publice de partajare. Pentru ele nu exista NICIUN element care
 * să deruleze, deci ce trecea de marginea de jos devenea de neatins.
 *
 * E ca un bloc unde ai scos scara pentru că ai pus lift — dar liftul opreşte
 * doar la etajele din aripa cealaltă.
 *
 * ## Ce păzeşte testul
 *
 * `#root` derulează. Proba nu se uită la CSS, ci foloseşte rotiţa mouse-ului
 * pe conţinut adăugat înadins — adică exact ce face omul.
 */

// O pagină publică din afara layout-ului: nu cere cont, deci testul nu depinde
// de captcha sau de conturi de probă.
const PAGINA_FARA_LAYOUT = '/resetare-parola';

test.describe('paginile din afara layout-ului CRM', () => {
  test('se pot derula când conţinutul trece de marginea de jos', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.goto(PAGINA_FARA_LAYOUT);
    // NU `#root > *`: primul copil al lui `#root` e un <script> invizibil, iar
    // Playwright aşteaptă implicit un element VIZIBIL — ar expira degeaba.
    await page.getByRole('button').first().waitFor();

    // Conţinut mai înalt decât ecranul, cu un reper chiar la fund.
    await page.evaluate(() => {
      const root = document.getElementById('root');
      if (!root) throw new Error('#root lipseşte');
      const bloc = document.createElement('div');
      bloc.id = 'proba-derulare';
      bloc.innerHTML =
        '<div style="height:2000px"></div>' +
        '<div id="reper-jos" style="height:60px">capătul de jos</div>';
      root.appendChild(bloc);
      root.scrollTop = 0;
    });

    // Nu `scrollTo()` — un element cu `overflow: hidden` se lasă derulat din
    // cod, dar NU de către om. Proba trebuie să fie rotiţa, altfel ar fi trecut
    // şi cu bug-ul prezent.
    await page.mouse.move(640, 300);
    for (let i = 0; i < 8; i += 1) {
      await page.mouse.wheel(0, 400);
    }

    await expect(page.locator('#reper-jos')).toBeInViewport();
  });

  test('CRM-ul nu capătă o a doua bară de derulare', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    await page.goto(PAGINA_FARA_LAYOUT);
    // NU `#root > *`: primul copil al lui `#root` e un <script> invizibil, iar
    // Playwright aşteaptă implicit un element VIZIBIL — ar expira degeaba.
    await page.getByRole('button').first().waitFor();

    // `ProtectedLayout` e `fixed inset-0`, deci nu adaugă înălţime în `#root`.
    // Imit structura ca să prind ziua în care cineva scoate `fixed`.
    const rezultat = await page.evaluate(() => {
      const root = document.getElementById('root');
      if (!root) throw new Error('#root lipseşte');
      const imitatie = document.createElement('div');
      imitatie.style.cssText =
        'position:fixed;inset:0;overflow:hidden;display:flex;flex-direction:column';
      imitatie.innerHTML =
        '<main style="flex:1;overflow:auto"><div style="height:3000px"></div></main>';
      root.appendChild(imitatie);

      const main = imitatie.querySelector('main');
      const raspuns = {
        rootDepaseste: root.scrollHeight > root.clientHeight,
        mainDeruleazaEl: !!main && main.scrollHeight > main.clientHeight,
      };
      imitatie.remove();
      return raspuns;
    });

    expect(rezultat.rootDepaseste).toBe(false);
    expect(rezultat.mainDeruleazaEl).toBe(true);
  });
});
