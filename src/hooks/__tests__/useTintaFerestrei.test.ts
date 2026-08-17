import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { useTintaFerestrei } from '../useTintaFerestrei';

/**
 * 🟥 Bugul, măsurat în browser pe 17 aug 2026 (`/documente`):
 *
 * Apeşi „Şterge" pe un contract SEMNAT → apare fereastra „Documentul e semnat".
 * Apeşi „Închide" → pentru o clipă apare „Şterge documentul ?", fără număr, cu
 * butonul roşu viu. Fereastra îşi schimbă textul în opusul lui exact în timp ce
 * dispare, fiindcă ţinta se goleşte înainte ca Radix să termine animaţia.
 */
describe('useTintaFerestrei', () => {
  it('începe goală', () => {
    const { result } = renderHook(() => useTintaFerestrei<string>(null));
    expect(result.current).toBeNull();
  });

  it('dă ţinta vie cât timp există', () => {
    const { result, rerender } = renderHook(({ t }) => useTintaFerestrei(t), {
      initialProps: { t: 'CC-2026-000004' as string | null },
    });
    expect(result.current).toBe('CC-2026-000004');

    rerender({ t: 'CC-2026-000005' });
    expect(result.current).toBe('CC-2026-000005');
  });

  it('🟥 ţine ultima ţintă după ce fereastra a fost închisă', () => {
    // Ăsta e tot rostul: la închidere ţinta vie devine `null`, dar fereastra e
    // încă pe ecran şi trebuie să scrie acelaşi lucru pe care-l scria.
    const { result, rerender } = renderHook(({ t }) => useTintaFerestrei(t), {
      initialProps: { t: 'CC-2026-000004' as string | null },
    });

    rerender({ t: null });

    expect(result.current).toBe('CC-2026-000004');
  });

  it('nu amestecă ţintele: a doua deschidere o arată pe a doua', () => {
    const { result, rerender } = renderHook(({ t }) => useTintaFerestrei(t), {
      initialProps: { t: 'CC-2026-000004' as string | null },
    });
    rerender({ t: null });
    rerender({ t: 'PVR-2026-0012' });

    expect(result.current).toBe('PVR-2026-0012');

    rerender({ t: null });
    expect(result.current).toBe('PVR-2026-0012');
  });

  it('merge şi pe obiecte, nu doar pe text', () => {
    const semnat = { id: '1', status: 'signed' as const };
    const { result, rerender } = renderHook(({ t }) => useTintaFerestrei(t), {
      initialProps: { t: semnat as typeof semnat | null },
    });

    rerender({ t: null });

    // Controlul negativ al bugului adevărat: dacă hook-ul ar da `null`, atunci
    // `tinta?.status === 'signed'` ar deveni `false`, iar fereastra ar trece pe
    // varianta de ŞTERGERE — fix ce se vedea pe ecran.
    expect(result.current?.status).toBe('signed');
  });

  it('tratează `undefined` la fel ca `null`', () => {
    const { result, rerender } = renderHook(({ t }) => useTintaFerestrei(t), {
      initialProps: { t: 'CC-2026-000004' as string | undefined },
    });

    rerender({ t: undefined });

    expect(result.current).toBe('CC-2026-000004');
  });

  it('rezistă când starea se schimbă din interiorul componentei', () => {
    // Cazul real: `setContractToDelete(null)` chemat din `onOpenChange`.
    let seteaza: ((v: string | null) => void) | undefined;
    const { result } = renderHook(() => {
      const [t, set] = useState<string | null>('CC-1');
      seteaza = set;
      return useTintaFerestrei(t);
    });

    expect(result.current).toBe('CC-1');
    act(() => seteaza?.(null));
    expect(result.current).toBe('CC-1');
  });
});
