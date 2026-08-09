import { describe, expect, it } from 'vitest';
import { saleFormSchema } from '../schema';

/**
 * Cele trei prețuri de pe o vânzare se închid: listă − reducere = final.
 *
 * # Ce se vedea
 *
 * Formularul avea două căsuțe de bani, „Preț vânzare" și „Discount", care **nu
 * vorbeau între ele**. Puteai scrie preț 49.500 și discount 5.000, iar
 * aplicația accepta. Clientul plătea 49.500 — discountul nu făcea nimic.
 *
 * # De ce nu făcea nimic
 *
 * Am urmărit `sales.discount_amount` prin tot codul: e adus în interogarea de
 * rapoarte (`useReportsSalesData.ts:50`), dar nu intră în niciun calcul.
 * Singurul loc unde se vedea era pagina de detaliu a vânzării. Era o căsuță
 * decorativă — un câmp de notițe cu nume de bani.
 *
 * Lipsea a treia cifră: prețul de LISTĂ. Fără ea, „reducere" nu însemna nimic,
 * pentru că nu exista nimic din care să se scadă.
 *
 * Comparație: o etichetă de reduceri pe care scrie doar „−300 lei", fără prețul
 * vechi tăiat deasupra. Nu poți verifica nimic.
 *
 * # De ce contează
 *
 * Draftul partenerului tipărește TREI cifre — `preț listă 21.900 − reducere 300
 * = valoare plată 21.600` (`document-form/schema.ts:130`). Clientul le vede pe
 * hârtie. Dacă nu se adună, el observă, noi nu.
 *
 * Regula stă în două locuri, ca să nu depindă de ușa pe care intri: aici și în
 * bază (`sales_cele_trei_preturi_se_inchid`).
 */

function vanzare(overrides: Record<string, unknown> = {}) {
  return {
    customer_id: 'c0000000-0000-0000-0000-000000000001',
    agent_id: 'a0000000-0000-0000-0000-000000000001',
    list_price: 25000,
    discount_amount: 1000,
    sale_price: 24000,
    status: 'castigat',
    // Obligatorie de pe 9 aug 2026 — o vânzare fără metodă de plată nu mai e
    // validă, deci fixtura trebuie s-o aibă ca testele să măsoare preţurile.
    payment_method: 'cash',
    ...overrides,
  };
}

describe('cele trei prețuri', () => {
  it('acceptă socoteala care se închide: 25.000 − 1.000 = 24.000', () => {
    expect(saleFormSchema.safeParse(vanzare()).success).toBe(true);
  });

  it('REFUZĂ socoteala care nu se închide', () => {
    const rezultat = saleFormSchema.safeParse(vanzare({ sale_price: 20000 }));
    expect(rezultat.success).toBe(false);
    if (!rezultat.success) {
      const problema = rezultat.error.issues.find((i) => i.path[0] === 'sale_price');
      expect(problema?.message).toBe('Listă − reducere trebuie să dea prețul de vânzare');
    }
  });

  it('refuză o reducere mai mare decât prețul de listă', () => {
    const rezultat = saleFormSchema.safeParse(vanzare({ discount_amount: 30000, sale_price: 1 }));
    expect(rezultat.success).toBe(false);
    if (!rezultat.success) {
      const problema = rezultat.error.issues.find((i) => i.path[0] === 'discount_amount');
      expect(problema?.message).toBe('Reducerea nu poate depăși prețul de listă');
    }
  });

  it('acceptă reducere zero, când finalul e chiar lista', () => {
    const rezultat = saleFormSchema.safeParse(vanzare({ discount_amount: 0, sale_price: 25000 }));
    expect(rezultat.success).toBe(true);
  });

  // O vânzare fără mașină n-are preț de listă. A inventa unul ar fi o
  // minciună, deci `null` rămâne valid — iar interfața arată „date lipsă",
  // nu „—" și nu zero.
  it('acceptă vânzarea fără preț de listă (fără mașină)', () => {
    const rezultat = saleFormSchema.safeParse(
      vanzare({ list_price: null, discount_amount: 0, sale_price: 24000 })
    );
    expect(rezultat.success).toBe(true);
  });

  it('fără preț de listă, verifică măcar că reducerea nu înghite tot prețul', () => {
    const rezultat = saleFormSchema.safeParse(
      vanzare({ list_price: null, discount_amount: 30000, sale_price: 24000 })
    );
    expect(rezultat.success).toBe(false);
    if (!rezultat.success) {
      const problema = rezultat.error.issues.find((i) => i.path[0] === 'discount_amount');
      expect(problema?.message).toBe('Reducerea nu poate depăși prețul de vânzare');
    }
  });

  it('câmpul gol de preț listă înseamnă „nu se știe", nu zero', () => {
    const rezultat = saleFormSchema.safeParse(
      vanzare({ list_price: '', discount_amount: 0, sale_price: 24000 })
    );
    expect(rezultat.success).toBe(true);
    if (rezultat.success) expect(rezultat.data.list_price).toBeNull();
  });

  it('refuză prețul de listă negativ', () => {
    const rezultat = saleFormSchema.safeParse(vanzare({ list_price: -1 }));
    expect(rezultat.success).toBe(false);
  });
});
