# Agent Objectives & Gamification — Design Spec

## Goal

Add a performance tracking and gamification layer to Primkron CRM that motivates sales agents through targets, leaderboards, achievements, and streaks, while giving dealership owners visibility and control over team objectives.

## Architecture

**Hybrid approach:** Dashboard widget (quick glance) + dedicated `/performanta` page (deep dive) + `/settings/obiective` (owner configures targets).

KPIs are calculated **live** from existing tables (sales, sales_pipeline, test_drives, tasks, customers) filtered by period dates. No snapshot tables for V1 — dealerships have <50 agents, queries are simple COUNT/SUM with date filters.

**Tech stack:** Supabase (PostgreSQL + RLS), React + TanStack Query, Lucide icons (no emojis).

---

## Data Model

### New Tables (3)

#### `agent_targets`
Stores target values per metric per period. `agent_id = NULL` means global default for all agents.

```sql
CREATE TABLE agent_targets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  agent_id uuid REFERENCES profiles(id) ON DELETE CASCADE, -- NULL = global
  metric text NOT NULL CHECK (metric IN (
    'sales_count', 'revenue', 'test_drives_completed',
    'deals_won', 'new_customers', 'task_completion_rate'
  )),
  target_value numeric NOT NULL CHECK (target_value > 0),
  period_start date NOT NULL,
  period_end date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT valid_period CHECK (period_end > period_start)
);

CREATE UNIQUE INDEX idx_agent_targets_unique
  ON agent_targets (dealership_id, COALESCE(agent_id, '00000000-0000-0000-0000-000000000000'), metric, period_start);
```

**Precedence:** Specific agent target > global target. If an agent has a personal override, it takes priority.

#### `agent_achievements`
Tracks unlocked achievements per agent. Permanent — once unlocked, never removed.

```sql
CREATE TABLE agent_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  achievement_code text NOT NULL,
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  metadata jsonb DEFAULT '{}',
  CONSTRAINT unique_achievement UNIQUE (agent_id, achievement_code)
);
```

#### `agent_streaks`
Tracks daily activity streaks per agent.

```sql
CREATE TABLE agent_streaks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dealership_id uuid NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  agent_id uuid NOT NULL UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  current_streak int NOT NULL DEFAULT 0,
  longest_streak int NOT NULL DEFAULT 0,
  last_activity_date date,
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

**Streak definition:** A "qualifying activity" is any of:
- Sale created (status != cancelled)
- Deal won (stage = 'castigat')
- Test drive completed (status = 'completed')
- Task completed (status = 'completed')

Logic: If `last_activity_date = yesterday` → increment `current_streak`. If `last_activity_date < yesterday` → reset to 1. Update `longest_streak` if current exceeds it.

### Settings (new columns on `dealership_settings` or `system_settings`)

```sql
ALTER TABLE dealerships ADD COLUMN IF NOT EXISTS gamification_period text NOT NULL DEFAULT 'monthly'
  CHECK (gamification_period IN ('weekly', 'monthly', 'quarterly', 'yearly'));
ALTER TABLE dealerships ADD COLUMN IF NOT EXISTS leaderboard_visible boolean NOT NULL DEFAULT true;
```

### Period Calculation

One period per dealership, chosen by owner. Period boundaries use **dealership timezone** (stored in dealership settings or defaults to Europe/Bucharest).

| Period | Start | End |
|--------|-------|-----|
| Weekly | Monday 00:00 | Sunday 23:59 |
| Monthly | 1st 00:00 | Last day 23:59 |
| Quarterly | Q1: Jan 1, Q2: Apr 1, Q3: Jul 1, Q4: Oct 1 |
| Yearly | Jan 1 00:00 | Dec 31 23:59 |

---

## 6 Core Metrics

All calculated live via RPC from existing tables. **All TIMESTAMPTZ columns use timezone-aware filtering:** `WHERE col >= period_start AT TIME ZONE tz AND col < (period_end + 1) AT TIME ZONE tz` (not naive BETWEEN).

| Metric | Source | Calculation |
|--------|--------|-------------|
| `sales_count` | `sales` | COUNT WHERE agent_id = X AND status != 'cancelled' AND created_at in period |
| `revenue` | `sales` | SUM(sale_price) WHERE agent_id = X AND status != 'cancelled' AND created_at in period |
| `test_drives_completed` | `test_drives` | COUNT WHERE assigned_agent_id = X AND status = 'completed' AND test_drive_date in period |
| `deals_won` | `sales_pipeline` | COUNT WHERE assigned_to = X AND stage = 'castigat' AND closed_date in period |
| `new_customers` | `customers` | COUNT WHERE added_by = X AND created_at in period |
| `task_completion_rate` | `tasks` | (completed / total) * 100 WHERE assigned_to = X AND created_at in period |

**Note:** `sales.status` has values: `waiting_payment`, `preparation`, `documents`, `ready`, `delivered`, `cancelled`. Filter out `cancelled` for both metrics and streak qualification.

---

## RPCs (5)

### `get_agent_performance(p_dealership_id uuid, p_agent_id uuid, p_period_start date, p_period_end date)`
Returns JSON with:
- All 6 metric values (current actuals)
- Target values for each metric (agent-specific or global fallback)
- Streak info (current_streak, longest_streak)
- Achievement count
- Locked achievement progress (current values for each of the 12 achievements)

### `get_leaderboard(p_dealership_id uuid, p_metric text, p_period_start date, p_period_end date)`
Returns ranked list of agents with:
- agent_id, full_name, avatar_url
- metric value
- target value and % completion
- `is_current` flag (for highlighting current user)

**Filters:** Only `WHERE is_active = true` agents appear. Respects `leaderboard_visible` setting — if false, agents only see their own position + total count.

### `check_and_update_streak(p_agent_id uuid)`
Called on each qualifying activity. Updates `agent_streaks` and checks achievement conditions. Returns any newly unlocked achievements (for toast notifications).

Internally also checks all 12 achievement conditions and inserts new ones (UNIQUE constraint prevents duplicates).

### `upsert_agent_targets(p_dealership_id uuid, p_targets jsonb)`
Owner-only. Accepts an array of `{agent_id, metric, target_value, period_start, period_end}` objects. Upserts into `agent_targets`. `agent_id = null` for global targets.

### `update_gamification_settings(p_dealership_id uuid, p_period text, p_leaderboard_visible boolean)`
Owner-only. Updates `gamification_period` and `leaderboard_visible` on `dealerships` table.

---

## 12 Achievements (Hardcoded V1)

All use Lucide icons, no emojis.

### Sales
| Code | Name (RO) | Condition | Icon |
|------|-----------|-----------|------|
| `first_sale` | Prima vânzare | 1 sale ever | `Star` |
| `sales_10_month` | 10 vânzări / perioadă | 10 sales in current period | `Trophy` |
| `sales_50_total` | 50 vânzări total | 50 cumulative sales | `Medal` |
| `revenue_100k` | 100k venit / perioadă | revenue ≥ 100k in period | `Gem` |

### Pipeline
| Code | Name (RO) | Condition | Icon |
|------|-----------|-----------|------|
| `conversion_80` | Conversie 80%+ | win rate ≥ 80%, min 5 deals in period | `TrendingUp` |
| `leaderboard_1` | #1 pe clasament | #1 on any metric at period end | `Crown` |

### Test Drives
| Code | Name (RO) | Condition | Icon |
|------|-----------|-----------|------|
| `td_10` | 10 test drive-uri | 10 completed TDs in period | `Car` |
| `td_to_sale` | TD convertit în vânzare | 5 TDs where customer later bought the car (JOIN test_drives.customer_id + car_id with sales.customer_id + car_id) | `Target` |

### Tasks & Discipline
| Code | Name (RO) | Condition | Icon |
|------|-----------|-----------|------|
| `tasks_100_ontime` | 100% tasks la timp | all tasks completed before due_date, min 10 | `CheckCircle` |
| `target_hit` | Target atins | any metric ≥ 100% of target | `Crosshair` |

### Streaks
| Code | Name (RO) | Condition | Icon |
|------|-----------|-----------|------|
| `streak_7` | Streak 7 zile | 7 consecutive days with activity | `Flame` |
| `streak_30` | Streak 30 zile | 30 consecutive days | `Zap` |

**Unlock behavior:** Achievements are permanent. Once unlocked, they stay. Locked achievements show current progress (e.g., "3/10", "87k/100k").

**Notifications:** When an achievement is unlocked, a toast notification appears. Uses existing notification system (`notifications` table).

---

## UI Components

### A) Dashboard Widget
Location: Dashboard page, alongside existing cards (Test Drives, Tasks, ITP/RCA alerts).

**Agent view:**
- Card title: "Performanța mea" with streak badge (Flame icon + count)
- Top 3 metrics with compact progress bars (highest-priority: sales, revenue, deals)
- Leaderboard position: "#2 din 5 agenți"
- "Vezi detalii →" link to `/performanta`

**Owner view:**
- Card title: "Performanță echipă"
- Team averages for top 3 metrics
- Top performer highlight
- "Vezi clasament →" link to `/performanta`

### B) Performance Page (`/performanta`)
New page in main sidebar navigation (between Reports and Settings).

**Agent view:**
- Period selector dropdown (shows current period based on dealership setting)
- 6 target cards with progress bars (color-coded: blue, amber, green, purple, pink, teal)
- Streak counter with current + longest record
- Leaderboard (if visible) with metric tabs (Vânzări | Venit | Deal-uri | Test Drives | Clienți | Tasks)
- Achievements grid: unlocked (solid border) + locked (dashed, semi-transparent, with progress)
- Click on any target card → detail dialog: big progress, you vs team avg vs leader, item list, 6-month trend

**Owner view (same page):**
- Agent dropdown selector in header ("Toți" or specific agent)
- Full leaderboard always visible (regardless of toggle)
- Can see any agent's detailed performance

### C) Settings Section (`/settings/obiective`)
Owner-only. New section in settings sidebar under COMPANIE group.

- Period selector (weekly/monthly/quarterly/yearly) — applies to whole dealership
- Toggle: "Arată clasament agenților" (default: on)
- 6 input fields for global target values
- Agent list with "Personalizează" button for per-agent overrides
- Save/cancel buttons

---

## Hooks (3)

- `useAgentPerformance(agentId, periodStart, periodEnd)` — performance data + targets + streak + locked achievement progress
- `useLeaderboard(metric, periodStart, periodEnd)` — ranked agent list
- `useGamificationSettings()` — period type, leaderboard visibility

**Cache invalidation:** When `check_and_update_streak` returns new achievements, invalidate `agentPerformance` and `leaderboard` query keys. When targets are saved, invalidate `agentPerformance`.

---

## Query Keys

```typescript
// Gamification
agentPerformance: (dealershipId: string, agentId: string, periodStart: string) =>
  ['agent-performance', dealershipId, agentId, periodStart],
leaderboard: (dealershipId: string, metric: string, periodStart: string) =>
  ['leaderboard', dealershipId, metric, periodStart],
gamificationSettings: (dealershipId: string) => ['gamification-settings', dealershipId],
```

---

## RLS Policies

- `agent_targets`: SELECT for own dealership members; INSERT/UPDATE/DELETE only via SECURITY DEFINER RPCs (owner only)
- `agent_achievements`: SELECT for own dealership; INSERT only via SECURITY DEFINER RPCs
- `agent_streaks`: SELECT for own dealership; UPDATE only via SECURITY DEFINER RPCs

---

## Error Handling

- No targets set → show "Niciun obiectiv setat" with link to settings (owner) or "Contactează owner-ul" (agent)
- Agent with no activity → show 0/target for all metrics, empty streak
- Single agent dealership → leaderboard hidden (min 2 agents to show)
- Period change mid-period → old targets remain for old period, new period starts fresh

---

## Out of Scope (V2+)

- Points/XP/Levels system
- Team competitions
- Configurable achievement engine (DB-driven rules)
- Snapshot/aggregate tables for performance
- Reward catalog / redemption
- Rolling periods
- Branch-scoped leaderboards
- Role-specific metric sets
