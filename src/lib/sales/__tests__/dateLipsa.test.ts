import { describe, expect, it } from 'vitest';
import type { Tables } from '@/integrations/supabase/types';
import { dateLipsaPeVanzare, textDateLipsa } from '@/lib/sales/dateLipsa';

// =============================================================================
// Semnul „lipsesc date" de pe vânzare (8 aug 2026).
//
// Ce apără: o vânzare născută dintr-un deal câştigat vine fără mod de plată,
// pentru că în Pipeline nu se scrie nicăieri cum plăteşte omul. 6 din 6 erau
// aşa. Vânzarea arăta întreagă, iar gaura o descopereai la facerea actelor.
// =============================================================================

const vanzare = (peste: Partial<Tables<'sales'>> = {}) =>
  ({ payment_method: 'cash', ...peste }) as Tables<'sales'>;

describe('ce lipseşte de pe o vânzare', () => {
  it('vânzare completă -> niciun semn', () => {
    expect(dateLipsaPeVanzare(vanzare())).toEqual([]);
    expect(textDateLipsa(vanzare())).toBeNull();
  });

  it('născută din Pipeline (fără mod de plată) -> semn', () => {
    const v = vanzare({ payment_method: null });
    expect(dateLipsaPeVanzare(v)).toEqual([{ camp: 'payment_method', eticheta: 'mod de plată' }]);
    expect(textDateLipsa(v)).toBe('Lipsesc date: mod de plată');
  });

  it('şir gol înseamnă tot „n-a ales"', () => {
    expect(textDateLipsa(vanzare({ payment_method: '' }))).toBe('Lipsesc date: mod de plată');
  });

  it('un mod de plată exotic dar scris NU e lipsă', () => {
    // Semnul întreabă „e completat?", nu „e din lista mea de valori".
    // Vocabularul îl păzeşte constrângerea din bază, nu ecranul.
    expect(textDateLipsa(vanzare({ payment_method: 'rate_dealer' }))).toBeNull();
  });

  it('celelalte câmpuri goale nu declanşează semnul', () => {
    // Numai ce e cu adevărat obligatoriu apare. Altfel semnul devine zgomot
    // şi omul se învaţă să-l ignore.
    const v = vanzare({ financing_type: null, financing_status: null, first_payment_at: null });
    expect(textDateLipsa(v)).toBeNull();
  });
});
