# Deal Stage History Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add deal stage history timeline tab, stagnation badges on pipeline cards, and configurable threshold settings.

**Architecture:** Three features sharing a common data layer: (1) `useDealStageHistory` hook feeds a vertical timeline in a new "Parcurs" tab on DealDetailPage, (2) stagnation calculation in `PipelineDealCard` using thresholds from dealership settings, (3) `PipelineSettingsSection` for manager-configurable thresholds stored as JSONB on `dealerships` table.

**Tech Stack:** React 18, TanStack Query, Supabase, TailwindCSS, shadcn/ui, Vitest

---

## File Structure

**New files:**
- `supabase/migrations/20260407110000_add_pipeline_stagnation_thresholds.sql` — migration
- `src/lib/stagnation.ts` — threshold defaults + utility functions (pure, testable)
- `src/hooks/useDealStageHistory.ts` — fetch stage history for a deal
- `src/hooks/useStagnationThresholds.ts` — read/write threshold settings
- `src/components/pipeline/DealStageTimeline.tsx` — vertical timeline component
- `src/components/settings/PipelineSettingsSection.tsx` — threshold config UI
- `src/test/stagnation.test.ts` — unit tests for stagnation utils
- `src/test/deal-stage-history.test.ts` — unit tests for timeline logic

**Modified files:**
- `src/pages/pipeline/DealDetailPage.tsx` — add "Parcurs" tab
- `src/components/pipeline/PipelineDealCard.tsx` — add stagnation badge
- `src/pages/settings/SettingsSidebar.tsx` — add Pipeline nav item
- `src/App.tsx` — add Pipeline settings route
- `src/lib/routes.ts` — add `setariPipeline` route
- `src/lib/queryKeys.ts` — add `stagnationThresholds` and `dealStageHistory` keys

---

### Task 1: DB Migration — stagnation thresholds column

**Files:**
- Create: `supabase/migrations/20260407110000_add_pipeline_stagnation_thresholds.sql`

- [ ] **Step 1: Write migration**

```sql
-- Add JSONB column for configurable stagnation thresholds per stage
-- NULL = use app-level defaults. Partial overrides merge with defaults.
ALTER TABLE public.dealerships
ADD COLUMN IF NOT EXISTS pipeline_stagnation_thresholds JSONB;

COMMENT ON COLUMN public.dealerships.pipeline_stagnation_thresholds IS
  'Per-stage stagnation thresholds in days. Keys: nou, contactat, interesat, oferta_trimisa, negociere. NULL = defaults.';
```

- [ ] **Step 2: Push migration**

Run: `SUPABASE_DB_PASSWORD='y2s$Nts5VNS*nNpSJ2VxaB8&8U' npx supabase db push`
Expected: Migration applied successfully

- [ ] **Step 3: Regenerate Supabase types**

Run: `npx supabase gen types typescript --project-id rlimecnytanppzmgbtlp > src/integrations/supabase/types.ts`
Expected: types.ts updated with `pipeline_stagnation_thresholds` on `dealerships` table

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 5: Commit**

```bash
git add supabase/migrations/20260407110000_add_pipeline_stagnation_thresholds.sql src/integrations/supabase/types.ts
git commit -m "feat: add pipeline_stagnation_thresholds JSONB column to dealerships"
```

---

### Task 2: Stagnation utilities (pure functions + tests)

**Files:**
- Create: `src/lib/stagnation.ts`
- Create: `src/test/stagnation.test.ts`

- [ ] **Step 1: Write tests for stagnation utilities**

```ts
// src/test/stagnation.test.ts
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STAGNATION_THRESHOLDS,
  getDaysInStage,
  getStageIndex,
  isRegression,
  isStagnant,
  mergeThresholds,
} from '@/lib/stagnation';

describe('DEFAULT_STAGNATION_THRESHOLDS', () => {
  it('defines thresholds for all 5 active stages', () => {
    expect(DEFAULT_STAGNATION_THRESHOLDS).toEqual({
      nou: 3,
      contactat: 5,
      interesat: 7,
      oferta_trimisa: 7,
      negociere: 10,
    });
  });

  it('does not define thresholds for closed stages', () => {
    expect(DEFAULT_STAGNATION_THRESHOLDS).not.toHaveProperty('castigat');
    expect(DEFAULT_STAGNATION_THRESHOLDS).not.toHaveProperty('pierdut');
  });
});

describe('mergeThresholds', () => {
  it('returns defaults when custom is null', () => {
    expect(mergeThresholds(null)).toEqual(DEFAULT_STAGNATION_THRESHOLDS);
  });

  it('returns defaults when custom is undefined', () => {
    expect(mergeThresholds(undefined)).toEqual(DEFAULT_STAGNATION_THRESHOLDS);
  });

  it('merges partial overrides with defaults', () => {
    const result = mergeThresholds({ nou: 5, negociere: 14 });
    expect(result).toEqual({
      nou: 5,
      contactat: 5,
      interesat: 7,
      oferta_trimisa: 7,
      negociere: 14,
    });
  });

  it('full override replaces all defaults', () => {
    const custom = { nou: 1, contactat: 2, interesat: 3, oferta_trimisa: 4, negociere: 5 };
    expect(mergeThresholds(custom)).toEqual(custom);
  });
});

describe('getDaysInStage', () => {
  it('returns 0 for today', () => {
    expect(getDaysInStage(new Date().toISOString())).toBe(0);
  });

  it('returns correct days for past date', () => {
    const fiveDaysAgo = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
    expect(getDaysInStage(fiveDaysAgo)).toBe(5);
  });

  it('returns 0 for null', () => {
    expect(getDaysInStage(null)).toBe(0);
  });
});

describe('isStagnant', () => {
  const thresholds = DEFAULT_STAGNATION_THRESHOLDS;

  it('returns false for closed stages', () => {
    const old = new Date(Date.now() - 100 * 24 * 60 * 60 * 1000).toISOString();
    expect(isStagnant('castigat', old, thresholds)).toBe(false);
    expect(isStagnant('pierdut', old, thresholds)).toBe(false);
  });

  it('returns false when under threshold', () => {
    const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    expect(isStagnant('nou', twoDaysAgo, thresholds)).toBe(false);
  });

  it('returns true when over threshold', () => {
    const tenDaysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
    expect(isStagnant('nou', tenDaysAgo, thresholds)).toBe(true);
  });

  it('returns false when exactly at threshold', () => {
    const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
    expect(isStagnant('nou', threeDaysAgo, thresholds)).toBe(false);
  });

  it('returns false for null stage_changed_at', () => {
    expect(isStagnant('nou', null, thresholds)).toBe(false);
  });
});

describe('getStageIndex', () => {
  it('returns correct index for known stages', () => {
    expect(getStageIndex('nou')).toBe(0);
    expect(getStageIndex('castigat')).toBe(5);
    expect(getStageIndex('pierdut')).toBe(6);
  });

  it('returns -1 for unknown stage', () => {
    expect(getStageIndex('unknown')).toBe(-1);
  });
});

describe('isRegression', () => {
  it('returns false when moving forward', () => {
    expect(isRegression('nou', 'contactat')).toBe(false);
    expect(isRegression('interesat', 'negociere')).toBe(false);
  });

  it('returns true when moving backward', () => {
    expect(isRegression('negociere', 'interesat')).toBe(true);
    expect(isRegression('oferta_trimisa', 'contactat')).toBe(true);
  });

  it('returns true when reopened from pierdut', () => {
    expect(isRegression('pierdut', 'negociere')).toBe(true);
    expect(isRegression('pierdut', 'nou')).toBe(true);
  });

  it('returns true when reopened from castigat', () => {
    expect(isRegression('castigat', 'negociere')).toBe(true);
  });

  it('returns false for same stage', () => {
    expect(isRegression('interesat', 'interesat')).toBe(false);
  });

  it('returns false when previous is null (first entry)', () => {
    expect(isRegression(null, 'nou')).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests — verify they fail**

Run: `npx vitest run src/test/stagnation.test.ts`
Expected: FAIL — module `@/lib/stagnation` not found

- [ ] **Step 3: Implement stagnation utilities**

```ts
// src/lib/stagnation.ts
import { PIPELINE_STAGES } from '@/hooks/usePipeline';

export const DEFAULT_STAGNATION_THRESHOLDS: Record<string, number> = {
  nou: 3,
  contactat: 5,
  interesat: 7,
  oferta_trimisa: 7,
  negociere: 10,
};

/**
 * Merge custom thresholds with defaults. Custom overrides take precedence.
 */
export function mergeThresholds(
  custom: Record<string, number> | null | undefined
): Record<string, number> {
  if (!custom) return { ...DEFAULT_STAGNATION_THRESHOLDS };
  return { ...DEFAULT_STAGNATION_THRESHOLDS, ...custom };
}

/**
 * Calculate days since a given ISO date string.
 */
export function getDaysInStage(stageChangedAt: string | null): number {
  if (!stageChangedAt) return 0;
  const changed = new Date(stageChangedAt);
  const now = new Date();
  const diffMs = now.getTime() - changed.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

/**
 * Check if a deal is stagnant (days in stage > threshold).
 */
export function isStagnant(
  stage: string | null,
  stageChangedAt: string | null,
  thresholds: Record<string, number>
): boolean {
  if (!stage || !stageChangedAt) return false;
  if (stage === 'castigat' || stage === 'pierdut') return false;
  const threshold = thresholds[stage];
  if (!threshold) return false;
  return getDaysInStage(stageChangedAt) > threshold;
}

/**
 * Get the index of a stage in the pipeline progression.
 */
export function getStageIndex(stage: string): number {
  return PIPELINE_STAGES.findIndex((s) => s.value === stage);
}

/**
 * Check if transitioning from previousStage to currentStage is a regression.
 */
export function isRegression(
  previousStage: string | null,
  currentStage: string
): boolean {
  if (!previousStage) return false;
  if (previousStage === currentStage) return false;
  const prevIdx = getStageIndex(previousStage);
  const currIdx = getStageIndex(currentStage);
  if (prevIdx === -1 || currIdx === -1) return false;
  return currIdx < prevIdx;
}
```

- [ ] **Step 4: Run tests — verify they pass**

Run: `npx vitest run src/test/stagnation.test.ts`
Expected: all tests PASS

- [ ] **Step 5: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 6: Commit**

```bash
git add src/lib/stagnation.ts src/test/stagnation.test.ts
git commit -m "feat: stagnation utility functions with tests"
```

---

### Task 3: Query keys + `useDealStageHistory` hook

**Files:**
- Modify: `src/lib/queryKeys.ts`
- Create: `src/hooks/useDealStageHistory.ts`

- [ ] **Step 1: Add query keys**

In `src/lib/queryKeys.ts`, add these two entries:

```ts
dealStageHistory: (dealId: string) => ['deal-stage-history', dealId] as const,
stagnationThresholds: (dealershipId?: string) => ['stagnation-thresholds', dealershipId] as const,
```

- [ ] **Step 2: Create useDealStageHistory hook**

```ts
// src/hooks/useDealStageHistory.ts
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';

export interface StageHistoryEntry {
  id: string;
  deal_id: string;
  stage: string;
  entered_at: string;
  exited_at: string | null;
  changed_by: string | null;
  note: string | null;
  dealership_id: string;
  created_at: string;
  profile: { full_name: string } | null;
}

export function useDealStageHistory(dealId: string | null) {
  return useQuery({
    queryKey: queryKeys.dealStageHistory(dealId || ''),
    queryFn: async () => {
      if (!dealId) return [];

      const { data, error } = await supabase
        .from('deal_stage_history')
        .select('*, profile:profiles!deal_stage_history_changed_by_fkey(full_name)')
        .eq('deal_id', dealId)
        .order('entered_at', { ascending: false });

      if (error) throw error;
      return (data || []) as StageHistoryEntry[];
    },
    enabled: !!dealId,
    staleTime: 30_000,
  });
}
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 4: Commit**

```bash
git add src/lib/queryKeys.ts src/hooks/useDealStageHistory.ts
git commit -m "feat: useDealStageHistory hook + query keys"
```

---

### Task 4: `DealStageTimeline` component + tests

**Files:**
- Create: `src/components/pipeline/DealStageTimeline.tsx`
- Create: `src/test/deal-stage-history.test.ts`

- [ ] **Step 1: Write timeline logic tests**

```ts
// src/test/deal-stage-history.test.ts
import { describe, expect, it } from 'vitest';
import { isRegression, getStageIndex } from '@/lib/stagnation';
import { PIPELINE_STAGES } from '@/hooks/usePipeline';

describe('Timeline display logic', () => {
  it('detects regression when deal goes backward in pipeline', () => {
    expect(isRegression('negociere', 'interesat')).toBe(true);
  });

  it('does not flag forward movement as regression', () => {
    expect(isRegression('contactat', 'interesat')).toBe(false);
  });

  it('flags reopened deal from pierdut as regression', () => {
    expect(isRegression('pierdut', 'contactat')).toBe(true);
  });

  it('calculates correct duration text', () => {
    // Test the formatDuration function
    const formatDuration = (enteredAt: string, exitedAt: string | null): string => {
      const start = new Date(enteredAt);
      const end = exitedAt ? new Date(exitedAt) : new Date();
      const diffMs = end.getTime() - start.getTime();
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      if (diffHours < 24) return `${diffHours} ore`;
      const diffDays = Math.floor(diffHours / 24);
      return diffDays === 1 ? '1 zi' : `${diffDays} zile`;
    };

    const now = new Date();
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
    expect(formatDuration(twoHoursAgo, null)).toBe('2 ore');

    const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString();
    const oneDayAgo = new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString();
    expect(formatDuration(threeDaysAgo, oneDayAgo)).toBe('2 zile');
  });

  it('stage colors match PIPELINE_STAGES definitions', () => {
    const stage = PIPELINE_STAGES.find((s) => s.value === 'negociere');
    expect(stage?.color).toBe('amber');
  });
});
```

- [ ] **Step 2: Run tests — verify they pass**

Run: `npx vitest run src/test/deal-stage-history.test.ts`
Expected: all PASS

- [ ] **Step 3: Create DealStageTimeline component**

```tsx
// src/components/pipeline/DealStageTimeline.tsx
import { format, parseISO } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Loader2, RotateCcw, TrendingUp } from 'lucide-react';
import { PIPELINE_STAGES } from '@/hooks/usePipeline';
import type { StageHistoryEntry } from '@/hooks/useDealStageHistory';
import { isRegression } from '@/lib/stagnation';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

const STAGE_DOT_COLORS: Record<string, string> = {
  slate: 'bg-slate-500',
  blue: 'bg-blue-500',
  cyan: 'bg-cyan-500',
  yellow: 'bg-yellow-500',
  amber: 'bg-amber-500',
  green: 'bg-green-500',
  red: 'bg-red-500',
};

function getStageColor(stage: string): string {
  const stageInfo = PIPELINE_STAGES.find((s) => s.value === stage);
  return STAGE_DOT_COLORS[stageInfo?.color || 'slate'] || 'bg-slate-500';
}

function getStageLabel(stage: string): string {
  return PIPELINE_STAGES.find((s) => s.value === stage)?.label || stage;
}

function formatDuration(enteredAt: string, exitedAt: string | null): string {
  const start = new Date(enteredAt);
  const end = exitedAt ? new Date(exitedAt) : new Date();
  const diffMs = end.getTime() - start.getTime();
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  if (diffHours < 24) return `${diffHours} ore`;
  const diffDays = Math.floor(diffHours / 24);
  return diffDays === 1 ? '1 zi' : `${diffDays} zile`;
}

interface DealStageTimelineProps {
  entries: StageHistoryEntry[];
  isLoading: boolean;
}

export function DealStageTimeline({ entries, isLoading }: DealStageTimelineProps) {
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
        <TrendingUp className="h-8 w-8 mb-2 opacity-50" />
        <p className="text-sm">Niciun istoric de etape înregistrat.</p>
      </div>
    );
  }

  return (
    <div className="space-y-0">
      {entries.map((entry, index) => {
        const isFirst = index === 0;
        const isLast = index === entries.length - 1;
        const isCurrent = isFirst && !entry.exited_at;
        const prevEntry = index < entries.length - 1 ? entries[index + 1] : null;
        const regression = prevEntry ? isRegression(prevEntry.stage, entry.stage) : false;
        const dotColor = getStageColor(entry.stage);

        return (
          <div key={entry.id} className="flex gap-3">
            {/* Timeline line + dot */}
            <div className="flex flex-col items-center w-5 shrink-0">
              <div
                className={cn(
                  'w-3 h-3 rounded-full shrink-0 mt-1',
                  dotColor,
                  isCurrent && 'ring-2 ring-offset-2 ring-offset-background ring-primary'
                )}
              />
              {!isLast && <div className="w-0.5 flex-1 bg-border min-h-[40px]" />}
            </div>

            {/* Content */}
            <div className={cn('pb-6', isLast && 'pb-0')}>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-medium text-sm">{getStageLabel(entry.stage)}</span>
                <span className="text-xs text-muted-foreground">
                  {formatDuration(entry.entered_at, entry.exited_at)}
                  {isCurrent && ' (acum)'}
                </span>
                {regression && (
                  <Badge
                    variant="outline"
                    className="text-[10px] border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-400 gap-0.5"
                  >
                    <RotateCcw className="h-2.5 w-2.5" />
                    Revenire
                  </Badge>
                )}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5">
                {entry.profile?.full_name
                  ? `Mutat de ${entry.profile.full_name}`
                  : 'Sistem'}
                {' · '}
                {format(parseISO(entry.entered_at), 'dd MMM yyyy, HH:mm', { locale: ro })}
              </div>
              {entry.note && (
                <p className="text-xs text-muted-foreground mt-1 italic">„{entry.note}"</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
```

- [ ] **Step 4: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 5: Commit**

```bash
git add src/components/pipeline/DealStageTimeline.tsx src/test/deal-stage-history.test.ts
git commit -m "feat: DealStageTimeline vertical timeline component"
```

---

### Task 5: Add "Parcurs" tab to DealDetailPage

**Files:**
- Modify: `src/pages/pipeline/DealDetailPage.tsx`

- [ ] **Step 1: Add imports**

At top of `DealDetailPage.tsx`, add:

```ts
import { useDealStageHistory } from '@/hooks/useDealStageHistory';
import { DealStageTimeline } from '@/components/pipeline/DealStageTimeline';
```

- [ ] **Step 2: Add 'parcurs' to VALID_TABS**

Change:
```ts
const VALID_TABS = ['info', 'note', 'sarcini', 'comunicare', 'activitate'];
```
To:
```ts
const VALID_TABS = ['info', 'note', 'sarcini', 'comunicare', 'parcurs', 'activitate'];
```

- [ ] **Step 3: Add the hook call**

After the existing `useDealActivityLog` call, add:

```ts
const { data: stageHistory = [], isLoading: stageHistoryLoading } = useDealStageHistory(id || null);
```

- [ ] **Step 4: Add "Parcurs" to mobile dropdown**

After the `comunicare` SelectItem (or after `sarcini` if no `customer_id`), add:

```tsx
<SelectItem value="parcurs">
  <span className="flex items-center gap-2">
    <TrendingUp className="h-4 w-4" />
    Parcurs
  </span>
</SelectItem>
```

- [ ] **Step 5: Add "Parcurs" to desktop TabsList**

After the `comunicare` TabsTrigger (or after `sarcini`), add:

```tsx
<TabsTrigger value="parcurs" className="gap-1.5 px-3">
  <TrendingUp className="h-4 w-4" />
  Parcurs
</TabsTrigger>
```

- [ ] **Step 6: Add TabsContent for "Parcurs"**

After the comunicare/sarcini TabsContent sections, add:

```tsx
{/* Parcurs Tab */}
<TabsContent
  value="parcurs"
  className="flex-1 min-h-0 overflow-auto data-[state=inactive]:hidden"
>
  <Card>
    <CardHeader>
      <CardTitle className="text-base">Parcursul deal-ului</CardTitle>
    </CardHeader>
    <CardContent>
      <DealStageTimeline entries={stageHistory} isLoading={stageHistoryLoading} />
    </CardContent>
  </Card>
</TabsContent>
```

- [ ] **Step 7: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 8: Verify in browser**

Open `http://localhost:8080`, navigate to a deal detail page, click "Parcurs" tab. Should show empty state or timeline entries if deal has history.

- [ ] **Step 9: Commit**

```bash
git add src/pages/pipeline/DealDetailPage.tsx
git commit -m "feat: add Parcurs tab with stage timeline to DealDetailPage"
```

---

### Task 6: Stagnation badge on PipelineDealCard

**Files:**
- Modify: `src/components/pipeline/PipelineDealCard.tsx`
- Create: `src/hooks/useStagnationThresholds.ts`

- [ ] **Step 1: Create useStagnationThresholds hook**

```ts
// src/hooks/useStagnationThresholds.ts
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { queryKeys } from '@/lib/queryKeys';
import { mergeThresholds } from '@/lib/stagnation';

export function useStagnationThresholds() {
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  const query = useQuery({
    queryKey: queryKeys.stagnationThresholds(dealershipId),
    queryFn: async () => {
      if (!dealershipId) return mergeThresholds(null);

      const { data, error } = await supabase
        .from('dealerships')
        .select('pipeline_stagnation_thresholds')
        .eq('id', dealershipId)
        .single();

      if (error) throw error;
      return mergeThresholds(
        data?.pipeline_stagnation_thresholds as Record<string, number> | null
      );
    },
    enabled: !!dealershipId,
    staleTime: 5 * 60 * 1000,
  });

  return {
    thresholds: query.data ?? mergeThresholds(null),
    isLoading: query.isLoading,
  };
}

export function useUpdateStagnationThresholds() {
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (thresholds: Record<string, number>) => {
      if (!profile?.dealership_id) throw new Error('No dealership');

      const { error } = await supabase
        .from('dealerships')
        .update({ pipeline_stagnation_thresholds: thresholds })
        .eq('id', profile.dealership_id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.stagnationThresholds(profile?.dealership_id),
      });
      toast.success('Pragurile de stagnare au fost salvate');
    },
    onError: () => {
      toast.error('Eroare la salvarea pragurilor');
    },
  });
}
```

- [ ] **Step 2: Add stagnation badge to PipelineDealCard**

In `PipelineDealCard.tsx`, add import:

```ts
import { isStagnant } from '@/lib/stagnation';
```

Update the interface to accept thresholds:

```ts
interface PipelineDealCardProps {
  deal: PipelineDeal;
  onClick?: () => void;
  onDragStart: (e: React.DragEvent, dealId: string) => void;
  isDragging?: boolean;
  stagnationThresholds: Record<string, number>;
}
```

Update the destructuring:

```ts
export const PipelineDealCard = ({ deal, onDragStart, isDragging, stagnationThresholds }: PipelineDealCardProps) => {
```

Add a stagnant memo after the existing `daysInStage` memo:

```ts
const stagnant = useMemo(() => {
  return isStagnant(deal.stage, deal.stage_changed_at || deal.created_at, stagnationThresholds);
}, [deal.stage, deal.stage_changed_at, deal.created_at, stagnationThresholds]);
```

Replace the existing `daysInStage` display section (the `<span>` with Clock icon around line 154-158):

```tsx
{daysInStage !== null && (
  <span
    className={cn(
      'flex items-center gap-0.5 text-xs',
      stagnant
        ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300 px-1.5 py-0.5 rounded-full font-semibold'
        : 'text-muted-foreground'
    )}
  >
    <Clock className="h-3 w-3" />
    {daysInStage}z
  </span>
)}
```

- [ ] **Step 3: Update PipelineKanban to pass thresholds**

In `PipelineKanban.tsx`, the component renders `PipelineColumn` which renders `PipelineDealCard`. Check the chain and pass `stagnationThresholds` prop through. In `PipelineKanban.tsx`, add:

```ts
import { useStagnationThresholds } from '@/hooks/useStagnationThresholds';
```

Inside the component, add:

```ts
const { thresholds: stagnationThresholds } = useStagnationThresholds();
```

Pass `stagnationThresholds` to each `PipelineColumn`, which passes it to `PipelineDealCard`. Check `PipelineColumn.tsx` for the card rendering and thread the prop through.

- [ ] **Step 4: Update PipelineColumn to accept and pass thresholds**

In `PipelineColumn.tsx`, add `stagnationThresholds: Record<string, number>` to its props interface and pass it to each `PipelineDealCard`:

```tsx
<PipelineDealCard
  key={deal.id}
  deal={deal}
  onDragStart={onDragStart}
  isDragging={draggingId === deal.id}
  stagnationThresholds={stagnationThresholds}
/>
```

- [ ] **Step 5: Update MobilePipelineView similarly**

Thread `stagnationThresholds` through `MobilePipelineView.tsx` → `PipelineDealCard` with the same pattern.

- [ ] **Step 6: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 7: Verify in browser**

Open `http://localhost:8080/pipeline`, look for any kanban card. Cards with deals older than their stage threshold should show the amber badge.

- [ ] **Step 8: Commit**

```bash
git add src/hooks/useStagnationThresholds.ts src/components/pipeline/PipelineDealCard.tsx src/components/pipeline/PipelineKanban.tsx src/components/pipeline/PipelineColumn.tsx src/components/pipeline/MobilePipelineView.tsx
git commit -m "feat: stagnation badge on pipeline deal cards"
```

---

### Task 7: Stagnation indicator on PipelineList (table view)

**Files:**
- Modify: `src/components/pipeline/PipelineList.tsx`

- [ ] **Step 1: Add imports and thresholds prop**

Add to imports:

```ts
import { useStagnationThresholds } from '@/hooks/useStagnationThresholds';
import { getDaysInStage, isStagnant } from '@/lib/stagnation';
```

Inside the component, add:

```ts
const { thresholds: stagnationThresholds } = useStagnationThresholds();
```

- [ ] **Step 2: Add stagnation cell to table rows**

In the table row rendering (where deal data is displayed), find the stage cell and add a "Zile" column after it. Add to `TableHeader`:

```tsx
<TableHead className="w-[80px]">Zile</TableHead>
```

Add matching `TableCell` in each row:

```tsx
<TableCell>
  {(() => {
    const days = getDaysInStage(deal.stage_changed_at || deal.created_at);
    const stagnant = isStagnant(deal.stage, deal.stage_changed_at || deal.created_at, stagnationThresholds);
    return (
      <span
        className={cn(
          'text-xs',
          stagnant
            ? 'inline-flex items-center gap-0.5 bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300 px-1.5 py-0.5 rounded-full font-semibold'
            : 'text-muted-foreground'
        )}
      >
        {days}z
      </span>
    );
  })()}
</TableCell>
```

- [ ] **Step 3: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 4: Verify in browser**

Open `http://localhost:8080/pipeline`, switch to list view. The "Zile" column should show days with amber badge for stagnant deals.

- [ ] **Step 5: Commit**

```bash
git add src/components/pipeline/PipelineList.tsx
git commit -m "feat: stagnation indicator in pipeline list view"
```

---

### Task 8: Pipeline settings section + route

**Files:**
- Create: `src/components/settings/PipelineSettingsSection.tsx`
- Modify: `src/pages/settings/SettingsSidebar.tsx`
- Modify: `src/App.tsx`
- Modify: `src/lib/routes.ts`

- [ ] **Step 1: Add route**

In `src/lib/routes.ts`, add:

```ts
setariPipeline: '/setari/pipeline',
```

- [ ] **Step 2: Add nav item in SettingsSidebar**

In `src/pages/settings/SettingsSidebar.tsx`, add import:

```ts
import { GitBranchPlus } from 'lucide-react';
```

In the "Companie" group items array, add after `obiective`:

```ts
{ label: 'Pipeline', path: '/setari/pipeline', icon: GitBranchPlus, ownerOnly: true },
```

- [ ] **Step 3: Create PipelineSettingsSection**

```tsx
// src/components/settings/PipelineSettingsSection.tsx
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PIPELINE_STAGES } from '@/hooks/usePipeline';
import {
  useStagnationThresholds,
  useUpdateStagnationThresholds,
} from '@/hooks/useStagnationThresholds';
import { DEFAULT_STAGNATION_THRESHOLDS } from '@/lib/stagnation';

const CONFIGURABLE_STAGES = PIPELINE_STAGES.filter(
  (s) => s.value !== 'castigat' && s.value !== 'pierdut'
);

export function PipelineSettingsSection() {
  const { thresholds, isLoading } = useStagnationThresholds();
  const updateThresholds = useUpdateStagnationThresholds();
  const [localThresholds, setLocalThresholds] = useState<Record<string, number>>(thresholds);

  useEffect(() => {
    setLocalThresholds(thresholds);
  }, [thresholds]);

  const handleChange = (stage: string, value: string) => {
    const num = Number.parseInt(value, 10);
    if (Number.isNaN(num) || num < 1) return;
    setLocalThresholds((prev) => ({ ...prev, [stage]: num }));
  };

  const handleSave = () => {
    updateThresholds.mutate(localThresholds);
  };

  const handleReset = () => {
    setLocalThresholds({ ...DEFAULT_STAGNATION_THRESHOLDS });
  };

  const hasChanges = JSON.stringify(localThresholds) !== JSON.stringify(thresholds);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Praguri stagnare</CardTitle>
          <CardDescription>
            Setați numărul de zile după care un deal este marcat ca stagnant în fiecare etapă.
            Deal-urile care depășesc pragul vor fi evidențiate cu un badge portocaliu în pipeline.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {CONFIGURABLE_STAGES.map((stage) => (
              <div key={stage.value} className="flex items-center gap-3">
                <Label className="w-32 shrink-0 text-sm">{stage.label}</Label>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={1}
                    value={localThresholds[stage.value] ?? ''}
                    onChange={(e) => handleChange(stage.value, e.target.value)}
                    className="w-20 h-9"
                  />
                  <span className="text-sm text-muted-foreground">zile</span>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3 mt-6">
            <Button
              onClick={handleSave}
              disabled={!hasChanges || updateThresholds.isPending}
              size="sm"
            >
              {updateThresholds.isPending ? (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <Save className="h-4 w-4 mr-1.5" />
              )}
              Salvează
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleReset}
              disabled={updateThresholds.isPending}
            >
              <RotateCcw className="h-4 w-4 mr-1.5" />
              Resetează la implicite
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
```

- [ ] **Step 4: Add route in App.tsx**

In the settings routes block (around line 295), add before the closing `</Route>`:

```tsx
<Route path="pipeline" element={<PipelineSettingsSection />} />
```

Add the lazy import at the top with the other settings imports:

```ts
const PipelineSettingsSection = lazy(() =>
  import('@/components/settings/PipelineSettingsSection').then((m) => ({
    default: m.PipelineSettingsSection,
  }))
);
```

(Check how other settings sections are imported in App.tsx and follow the same pattern — may be direct import or lazy.)

- [ ] **Step 5: Verify TypeScript compiles**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 6: Verify in browser**

Open `http://localhost:8080/setari/pipeline`. Should show the threshold configuration card with 5 stages and number inputs.

- [ ] **Step 7: Commit**

```bash
git add src/components/settings/PipelineSettingsSection.tsx src/pages/settings/SettingsSidebar.tsx src/App.tsx src/lib/routes.ts
git commit -m "feat: pipeline stagnation threshold settings page"
```

---

### Task 9: Run all tests + final verification

**Files:** none (verification only)

- [ ] **Step 1: Run all tests**

Run: `npx vitest run`
Expected: all tests pass, including new stagnation + timeline tests

- [ ] **Step 2: TypeScript check**

Run: `npx tsc --noEmit`
Expected: zero errors

- [ ] **Step 3: Browser verification — Parcurs tab**

1. Open `http://localhost:8080/pipeline`
2. Click on a deal → detail page
3. Click "Parcurs" tab
4. Verify: empty state shown OR timeline entries if deal has history
5. Change deal stage from dropdown → verify "Parcurs" tab updates with new entry

- [ ] **Step 4: Browser verification — stagnation badges**

1. Go to `http://localhost:8080/pipeline` (kanban view)
2. Look for deals with amber badges — if none, check `stage_changed_at` dates in DB
3. Switch to list view → verify "Zile" column shows badge for stagnant deals

- [ ] **Step 5: Browser verification — settings**

1. Go to `http://localhost:8080/setari/pipeline`
2. Change a threshold (e.g., "Nou" from 3 to 1)
3. Click "Salvează" → toast success
4. Go back to pipeline → verify badge appears on deals with >1 day in "Nou"
5. Return to settings → click "Resetează la implicite" → "Salvează"

- [ ] **Step 6: Biome format**

Run: `npx @biomejs/biome format --write src/lib/stagnation.ts src/hooks/useDealStageHistory.ts src/hooks/useStagnationThresholds.ts src/components/pipeline/DealStageTimeline.tsx src/components/settings/PipelineSettingsSection.tsx src/test/stagnation.test.ts src/test/deal-stage-history.test.ts`
Expected: formatted without errors
