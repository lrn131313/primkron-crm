import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useMediaQuery } from '@/hooks/useMediaQuery';

type ChangeHandler = (e: { matches: boolean }) => void;

function createMockMatchMedia(initialMatch: boolean) {
  const listeners: ChangeHandler[] = [];

  const mql = {
    matches: initialMatch,
    media: '',
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn((_event: string, handler: ChangeHandler) => {
      listeners.push(handler);
    }),
    removeEventListener: vi.fn((_event: string, handler: ChangeHandler) => {
      const idx = listeners.indexOf(handler);
      if (idx !== -1) listeners.splice(idx, 1);
    }),
    dispatchEvent: vi.fn(),
  };

  return {
    mql,
    listeners,
    matchMediaFn: vi.fn().mockReturnValue(mql),
  };
}

describe('useMediaQuery', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns true when media query matches', () => {
    const { matchMediaFn } = createMockMatchMedia(true);
    window.matchMedia = matchMediaFn;

    const { result } = renderHook(() => useMediaQuery('(min-width: 768px)'));
    expect(result.current).toBe(true);
  });

  it('returns false when media query does not match', () => {
    const { matchMediaFn } = createMockMatchMedia(false);
    window.matchMedia = matchMediaFn;

    const { result } = renderHook(() => useMediaQuery('(min-width: 768px)'));
    expect(result.current).toBe(false);
  });

  it('updates when media query change event fires', () => {
    const { mql, listeners, matchMediaFn } = createMockMatchMedia(false);
    window.matchMedia = matchMediaFn;

    const { result } = renderHook(() => useMediaQuery('(min-width: 768px)'));
    expect(result.current).toBe(false);

    act(() => {
      mql.matches = true;
      for (const listener of listeners) {
        listener({ matches: true });
      }
    });

    expect(result.current).toBe(true);
  });

  it('cleans up event listener on unmount', () => {
    const { mql, matchMediaFn } = createMockMatchMedia(false);
    window.matchMedia = matchMediaFn;

    const { unmount } = renderHook(() => useMediaQuery('(min-width: 768px)'));
    unmount();

    expect(mql.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('passes the query string to matchMedia', () => {
    const { matchMediaFn } = createMockMatchMedia(false);
    window.matchMedia = matchMediaFn;

    renderHook(() => useMediaQuery('(max-width: 1024px)'));
    expect(matchMediaFn).toHaveBeenCalledWith('(max-width: 1024px)');
  });
});
