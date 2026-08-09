import { describe, expect, it } from 'vitest';
import { dealFormSchema } from '../schema';

/**
 * Un deal nu poate fi „Câștigat" fără preț.
 *
 * # Ce se vedea
 *
 * Muți cartonașul pe „Câștigat" și, în spate, se năștea singură o vânzare.
 * Prețul ei se lua din „valoarea așteptată" a dealului — iar dacă rubrica aia
 * era goală, baza scria tăcut **zero**. În lista de vânzări apărea un rând de
 * „0,00 €" care arăta ca orice altă vânzare.
 *
 * # Regula, simetrică cu cea de la „Pierdut"
 *
 * Formularul cere deja motivul când muți pe „Pierdut" — pentru că un deal
 * pierdut fără motiv nu spune nimic. La fel: un deal câștigat fără preț nu
 * spune nimic. **Câștigat înseamnă că s-a bătut palma pe o sumă.**
 *
 * În etapele dinainte (nou, contactat, interesat) prețul poate lipsi pe bună
 * dreptate — încă nu se știe. Regula se aplică exact în momentul în care suma
 * devine un fapt.
 *
 * # De ce contează
 *
 * Aceeași regulă stă în trei locuri, ca să nu depindă de ușa pe care intri:
 * aici (formularul dealului), în formularul vânzării, și în bază — trigger-ul
 * care refuză mutarea pe „Câștigat" fără preț. O regulă care trăiește doar în
 * interfață e o sugestie pentru cine intră pe ușa din față.
 */

function dealValid(overrides: Record<string, unknown> = {}) {
  return {
    customer_id: 'c0000000-0000-0000-0000-000000000001',
    assigned_to: 'a0000000-0000-0000-0000-000000000001',
    stage: 'negociere',
    ...overrides,
  };
}

describe('prețul așteptat al dealului', () => {
  it('poate lipsi cât timp dealul e în negociere — încă nu se știe suma', () => {
    const rezultat = dealFormSchema.safeParse(dealValid({ expected_price: null }));
    expect(rezultat.success).toBe(true);
  });

  it('poate lipsi și pe „nou"', () => {
    const rezultat = dealFormSchema.safeParse(dealValid({ stage: 'nou' }));
    expect(rezultat.success).toBe(true);
  });

  it('devine OBLIGATORIU la mutarea pe „Câștigat"', () => {
    const rezultat = dealFormSchema.safeParse(
      dealValid({ stage: 'castigat', expected_price: null })
    );
    expect(rezultat.success).toBe(false);
    if (!rezultat.success) {
      const problema = rezultat.error.issues.find((i) => i.path[0] === 'expected_price');
      expect(problema?.message).toBe('Prețul este obligatoriu pentru un deal câștigat');
    }
  });

  it('zero nu ține loc de preț pe „Câștigat"', () => {
    const rezultat = dealFormSchema.safeParse(dealValid({ stage: 'castigat', expected_price: 0 }));
    expect(rezultat.success).toBe(false);
    if (!rezultat.success) {
      const problema = rezultat.error.issues.find((i) => i.path[0] === 'expected_price');
      expect(problema?.message).toBe('Prețul este obligatoriu pentru un deal câștigat');
    }
  });

  it('trece cu preț pozitiv pe „Câștigat"', () => {
    const rezultat = dealFormSchema.safeParse(
      dealValid({ stage: 'castigat', expected_price: 24900 })
    );
    expect(rezultat.success).toBe(true);
  });

  it('nu cere preț pe „Pierdut" — acolo se cere motivul', () => {
    const rezultat = dealFormSchema.safeParse(
      dealValid({ stage: 'pierdut', loss_reason: 'a cumpărat din altă parte' })
    );
    expect(rezultat.success).toBe(true);
  });
});
