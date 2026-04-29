import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { TaskFormTask } from '@/features/task-form/mappers';

// ---------------------------------------------------------------------------
// Regression suite for the assignee bug fixed in commit fbea8a8.
//
// Before the fix, useTaskFormState used a `hydratedRef` that blocked the
// hydration effect after the initial render. Background refetches (e.g.
// after an invalidate) updated the React-Query cache but the form stayed
// frozen on stale values, silently letting users save the wrong assignees.
//
// Two contracts the fix has to keep:
//   1. When task data changes (new dataUpdatedAt), the form re-hydrates.
//   2. When the user has dirty in-flight edits, a background refetch does
//      NOT clobber them — saved edits beat any concurrent server snapshot.
// ---------------------------------------------------------------------------

let supabaseResponse: { data: TaskFormTask | null; error: Error | null } = {
  data: null,
  error: null,
};

function setSupabaseResponse(data: TaskFormTask | null) {
  supabaseResponse = { data, error: null };
}

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn(async () => supabaseResponse),
        })),
      })),
    })),
  },
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    profile: { id: 'user-1', dealership_id: 'd1', full_name: 'Test', role: 'owner' },
    role: 'owner',
    user: { id: 'user-1' },
    isLoading: false,
  }),
}));

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useParams: () => ({ id: 'task-1' }),
    useSearchParams: () => [new URLSearchParams(), vi.fn()] as const,
  };
});

// Imports MUST come after vi.mock
import { useTaskFormState } from '@/features/task-form/hooks/useTaskFormState';

function makeTask(assigneeIds: string[]): TaskFormTask {
  return {
    id: 'task-1',
    title: 'Test',
    description: null,
    status: 'pending',
    priority: 'medium',
    task_type: 'other',
    due_date: null,
    assigned_to: assigneeIds[0] ?? null,
    related_customer_id: null,
    related_car_id: null,
    recurrence_type: null,
    recurrence_interval: null,
    recurrence_end_date: null,
    task_assignees: assigneeIds.map((user_id) => ({ user_id })),
    customer: null,
    car: null,
  };
}

function makeClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0, staleTime: 0 } },
  });
}

function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client }, children);
}

describe('useTaskFormState — re-hydration on fresh task data', () => {
  beforeEach(() => {
    setSupabaseResponse(null);
  });

  it('re-hydrates form when fresh task data arrives via refetch', async () => {
    setSupabaseResponse(makeTask(['u1']));
    const client = makeClient();
    const { result } = renderHook(() => useTaskFormState(), { wrapper: wrapper(client) });

    await waitFor(() => {
      expect(result.current.form.getValues('assigned_to')).toEqual(['u1']);
    });

    // Server now reports two assignees (e.g. another agent edited concurrently
    // or the user just saved and the cache was invalidated). The hook must
    // pick this up on the next refetch.
    setSupabaseResponse(makeTask(['u1', 'u2']));
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['task-form', 'task-1'] });
    });

    await waitFor(() => {
      expect(result.current.form.getValues('assigned_to')).toEqual(['u1', 'u2']);
    });
  });

  it('preserves dirty in-flight edits during a background refetch', async () => {
    setSupabaseResponse(makeTask(['u1']));
    const client = makeClient();
    const { result } = renderHook(() => useTaskFormState(), { wrapper: wrapper(client) });

    await waitFor(() => {
      expect(result.current.form.getValues('assigned_to')).toEqual(['u1']);
    });

    // User starts editing — adds a second assignee in the form.
    act(() => {
      result.current.form.setValue('assigned_to', ['u1', 'u2'], { shouldDirty: true });
    });
    expect(result.current.form.formState.isDirty).toBe(true);

    // A refetch fires (window focus, staleTime: 0, etc.) and the server still
    // returns the pre-edit snapshot. The form must NOT be clobbered.
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['task-form', 'task-1'] });
    });

    expect(result.current.form.getValues('assigned_to')).toEqual(['u1', 'u2']);
    expect(result.current.form.formState.isDirty).toBe(true);
  });
});
