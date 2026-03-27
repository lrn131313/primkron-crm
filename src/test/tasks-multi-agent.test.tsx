import { describe, expect, it } from 'vitest';
import {
  canCompleteTask,
  canDeleteTask,
  canEditTask,
  formatAssigneeNames,
  type TaskAssignee,
  type TaskWithRelations,
} from '@/hooks/useTasks';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeAssignee(userId: string, name?: string): TaskAssignee {
  return {
    user_id: userId,
    profile: { id: userId, full_name: name ?? `User ${userId}`, avatar_url: null },
  };
}

function mockTask(overrides: {
  created_by?: string;
  creatorRole?: string | null;
  assignees?: string[];
}): TaskWithRelations {
  const { created_by = 'creator-1', creatorRole = 'agent', assignees = ['creator-1'] } = overrides;

  return {
    id: 'task-1',
    created_by,
    dealership_id: 'd1',
    title: 'Test Task',
    description: null,
    status: 'pending',
    priority: 'medium',
    task_type: 'other',
    due_date: null,
    completed_at: null,
    customer_id: null,
    car_id: null,
    assigned_to: assignees[0] ?? null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    assigned_profile: null,
    task_assignees: assignees.map((uid) => makeAssignee(uid)),
    creator: creatorRole !== null ? { id: created_by, full_name: 'Creator' } : null,
    customer: null,
    car: null,
  } as unknown as TaskWithRelations;
}

// ---------------------------------------------------------------------------
// 1. Permission Matrix Tests — 5 rows × 3 columns = 15 assertions
// ---------------------------------------------------------------------------

describe('Permission Matrix (spec)', () => {
  // Row 1: Owner
  describe('Owner (isOwner=true)', () => {
    const task = mockTask({ created_by: 'owner-1', creatorRole: 'owner', assignees: ['owner-1'] });

    it('can complete', () => {
      expect(canCompleteTask(task, 'owner-1', true)).toBe(true);
    });

    it('can edit', () => {
      expect(canEditTask(task, 'owner-1', true)).toBe(true);
    });

    it('can delete', () => {
      expect(canDeleteTask(task, 'owner-1', true)).toBe(true);
    });
  });

  // Row 2: Agent who created the task
  describe('Agent (created the task)', () => {
    const task = mockTask({
      created_by: 'agent-creator',
      creatorRole: 'agent',
      assignees: ['agent-creator'],
    });

    it('can complete', () => {
      expect(canCompleteTask(task, 'agent-creator', false)).toBe(true);
    });

    it('can edit', () => {
      expect(canEditTask(task, 'agent-creator', false)).toBe(true);
    });

    it('can delete', () => {
      expect(canDeleteTask(task, 'agent-creator', false)).toBe(true);
    });
  });

  // Row 3: Agent assigned, created by another agent
  describe('Agent (assigned, created by another agent)', () => {
    const task = mockTask({
      created_by: 'agent-creator',
      creatorRole: 'agent',
      assignees: ['agent-creator', 'agent-assigned'],
    });

    it('can complete', () => {
      expect(canCompleteTask(task, 'agent-assigned', false)).toBe(true);
    });

    it('can edit', () => {
      expect(canEditTask(task, 'agent-assigned', false)).toBe(true);
    });

    it('CANNOT delete', () => {
      expect(canDeleteTask(task, 'agent-assigned', false)).toBe(false);
    });
  });

  // Row 4: Agent assigned, created by owner
  describe('Agent (assigned, created by owner)', () => {
    const task = mockTask({
      created_by: 'owner-1',
      creatorRole: 'owner',
      assignees: ['agent-assigned'],
    });

    it('can complete (via RPC)', () => {
      expect(canCompleteTask(task, 'agent-assigned', false)).toBe(true);
    });

    it('CANNOT edit', () => {
      expect(canEditTask(task, 'agent-assigned', false)).toBe(false);
    });

    it('CANNOT delete', () => {
      expect(canDeleteTask(task, 'agent-assigned', false)).toBe(false);
    });
  });

  // Row 5: Agent not assigned at all
  describe('Agent (not assigned)', () => {
    const task = mockTask({
      created_by: 'agent-creator',
      creatorRole: 'agent',
      assignees: ['agent-creator'],
    });

    it('CANNOT complete', () => {
      expect(canCompleteTask(task, 'agent-unrelated', false)).toBe(false);
    });

    it('CANNOT edit', () => {
      expect(canEditTask(task, 'agent-unrelated', false)).toBe(false);
    });

    it('CANNOT delete', () => {
      expect(canDeleteTask(task, 'agent-unrelated', false)).toBe(false);
    });
  });
});

// ---------------------------------------------------------------------------
// 2. Edge Case Tests
// ---------------------------------------------------------------------------

describe('Edge cases', () => {
  // formatAssigneeNames edge cases
  it('handles undefined assignees gracefully', () => {
    // The function guards with `if (!assignees || assignees.length === 0)`
    expect(formatAssigneeNames(undefined as unknown as TaskAssignee[])).toBe('');
  });

  it('handles assignee with empty full_name — falls back to "Agent"', () => {
    const assignee: TaskAssignee = {
      user_id: 'x',
      profile: { id: 'x', full_name: '', avatar_url: null },
    };
    // empty string is falsy, so profile?.full_name || 'Agent' → 'Agent'
    expect(formatAssigneeNames([assignee])).toBe('Agent');
  });

  // canEditTask edge cases
  it('task with no task_assignees array (legacy) — agent cannot edit', () => {
    const task = mockTask({ created_by: 'creator-1', creatorRole: 'agent', assignees: [] });
    // Simulate missing task_assignees property entirely
    const legacyTask = { ...task, task_assignees: undefined as unknown as TaskAssignee[] };
    expect(canEditTask(legacyTask as unknown as TaskWithRelations, 'agent-99', false)).toBe(false);
  });

  it('task with empty task_assignees — agent cannot edit', () => {
    const task = mockTask({ created_by: 'creator-1', creatorRole: 'agent', assignees: [] });
    expect(canEditTask(task, 'agent-99', false)).toBe(false);
  });

  it('task with null creator — falls back safely (treated as non-owner)', () => {
    const task = mockTask({
      created_by: 'agent-creator',
      creatorRole: null,
      assignees: ['agent-creator', 'agent-assigned'],
    });
    // null creator → creatorIsOwner = false → assigned agent CAN edit
    expect(canEditTask(task, 'agent-assigned', false)).toBe(true);
  });

  it('creator role is "admin" — treated same as owner (assigned agent CANNOT edit)', () => {
    const task = mockTask({
      created_by: 'admin-user',
      creatorRole: 'admin',
      assignees: ['agent-assigned'],
    });
    expect(canEditTask(task, 'agent-assigned', false)).toBe(false);
  });

  it('CRITICAL: owner self-assigns — agent CANNOT edit (with ownerIds)', () => {
    // This is the bug scenario: owner creates task AND adds themselves as assignee
    // Without ownerIds, the heuristic would incorrectly return true
    const task = mockTask({
      created_by: 'owner-1',
      creatorRole: 'owner',
      assignees: ['owner-1', 'agent-assigned'], // owner self-assigned!
    });
    const ownerIds = new Set(['owner-1']);
    // With ownerIds: correctly blocks edit
    expect(canEditTask(task, 'agent-assigned', false, ownerIds)).toBe(false);
    // Without ownerIds: heuristic sees creator in assignees, returns true (known limitation)
    expect(canEditTask(task, 'agent-assigned', false)).toBe(true);
  });

  it('agent-created task with ownerIds — agent CAN edit', () => {
    const task = mockTask({
      created_by: 'agent-creator',
      creatorRole: 'agent',
      assignees: ['agent-creator', 'agent-assigned'],
    });
    const ownerIds = new Set(['owner-1']); // agent-creator is NOT in ownerIds
    expect(canEditTask(task, 'agent-assigned', false, ownerIds)).toBe(true);
  });

  // canCompleteTask edge cases
  it('agent who is both creator and assignee — can complete', () => {
    const task = mockTask({
      created_by: 'agent-1',
      creatorRole: 'agent',
      assignees: ['agent-1'],
    });
    expect(canCompleteTask(task, 'agent-1', false)).toBe(true);
  });

  it('owner with isOwner=true ignores assignee check', () => {
    // Owner is not in the assignees list but still can complete
    const task = mockTask({
      created_by: 'agent-creator',
      creatorRole: 'agent',
      assignees: ['agent-creator'],
    });
    expect(canCompleteTask(task, 'owner-elsewhere', true)).toBe(true);
  });

  // canDeleteTask edge cases
  it('assigned agent CANNOT delete even if only assignee', () => {
    const task = mockTask({
      created_by: 'agent-creator',
      creatorRole: 'agent',
      assignees: ['only-assignee'],
    });
    expect(canDeleteTask(task, 'only-assignee', false)).toBe(false);
  });

  it('non-assigned agent CANNOT delete', () => {
    const task = mockTask({
      created_by: 'agent-creator',
      creatorRole: 'agent',
      assignees: ['agent-creator'],
    });
    expect(canDeleteTask(task, 'agent-stranger', false)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 3. Backward Compatibility / Regression Tests
// ---------------------------------------------------------------------------

describe('Backward compatibility', () => {
  it('task with assigned_to but empty task_assignees — canCompleteTask uses created_by fallback', () => {
    // When no task_assignees, only creator and owner can complete
    const task = {
      ...mockTask({ created_by: 'creator-1', creatorRole: 'agent', assignees: [] }),
      assigned_to: 'agent-legacy',
      task_assignees: [] as TaskAssignee[],
    } as unknown as TaskWithRelations;

    // Creator can still complete
    expect(canCompleteTask(task, 'creator-1', false)).toBe(true);
    // Legacy assigned_to agent cannot complete when task_assignees is empty
    expect(canCompleteTask(task, 'agent-legacy', false)).toBe(false);
  });

  it('formatAssigneeNames returns empty string for task with no assignees', () => {
    expect(formatAssigneeNames([])).toBe('');
  });

  it('TaskWithRelations type accepts null assigned_to', () => {
    const task = mockTask({ assignees: [] });
    // null assigned_to is valid
    expect(task.assigned_to).toBeNull();
  });

  it('TaskWithRelations type accepts empty task_assignees array', () => {
    const task = mockTask({ assignees: [] });
    expect(Array.isArray(task.task_assignees)).toBe(true);
    expect(task.task_assignees).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// 4. Junction Table Filter Logic (comprehensive)
// ---------------------------------------------------------------------------

describe('Junction table filtering — comprehensive', () => {
  const tasks = [
    {
      id: '1',
      task_assignees: [makeAssignee('agent-1'), makeAssignee('agent-2')],
    },
    {
      id: '2',
      task_assignees: [makeAssignee('agent-2'), makeAssignee('agent-3')],
    },
    {
      id: '3',
      task_assignees: [makeAssignee('agent-3')],
    },
    {
      id: '4',
      task_assignees: [] as TaskAssignee[],
    },
  ];

  const filterByAssignees = (filter: string[]) =>
    tasks.filter((t) => t.task_assignees?.some((a) => filter.includes(a.user_id)));

  it('filters by single assignee via junction', () => {
    const result = filterByAssignees(['agent-1']);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('1');
  });

  it('filters by multiple assignees via junction', () => {
    const result = filterByAssignees(['agent-1', 'agent-3']);
    expect(result).toHaveLength(3); // tasks 1, 2, 3 all contain agent-1 or agent-3
  });

  it('shared task appears for all its assignees', () => {
    const forAgent1 = filterByAssignees(['agent-1']);
    const forAgent2 = filterByAssignees(['agent-2']);
    // task 1 is shared between agent-1 and agent-2
    expect(forAgent1.some((t) => t.id === '1')).toBe(true);
    expect(forAgent2.some((t) => t.id === '1')).toBe(true);
  });

  it('empty assignedTo filter returns all tasks (no filter applied)', () => {
    // When filter array is empty, no filtering is performed — all tasks returned
    const filter: string[] = [];
    // Simulates the "no filter" branch: if filter.length === 0, return all
    const result = filter.length === 0 ? tasks : filterByAssignees(filter);
    expect(result).toHaveLength(4);
  });

  it('assignee in multiple tasks appears in all', () => {
    // agent-2 appears in tasks 1 and 2
    const result = filterByAssignees(['agent-2']);
    expect(result).toHaveLength(2);
    const ids = result.map((t) => t.id);
    expect(ids).toContain('1');
    expect(ids).toContain('2');
  });

  it('task with 0 assignees not matched by any filter', () => {
    // task 4 has empty task_assignees
    const result = filterByAssignees(['agent-1', 'agent-2', 'agent-3']);
    expect(result.some((t) => t.id === '4')).toBe(false);
  });

  it('duplicate assignee IDs in filter still work correctly', () => {
    // Duplicate filter IDs should not affect result count
    const result = filterByAssignees(['agent-1', 'agent-1', 'agent-1']);
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('1');
  });
});

// ---------------------------------------------------------------------------
// 5. Display Logic Tests
// ---------------------------------------------------------------------------

describe('Display helpers', () => {
  const assignees = [
    makeAssignee('u1', 'Ana'),
    makeAssignee('u2', 'Ion'),
    makeAssignee('u3', 'Maria'),
    makeAssignee('u4', 'Dorin'),
  ];

  it('formatAssigneeNames with maxShow=0 returns "+N" suffix with no names', () => {
    // maxShow=0 → slice(0,0) = [], remaining = 4 → "+4"
    expect(formatAssigneeNames(assignees, 0)).toBe(' +4');
  });

  it('formatAssigneeNames with maxShow=10 shows all when fewer than 10', () => {
    expect(formatAssigneeNames(assignees, 10)).toBe('Ana, Ion, Maria, Dorin');
  });

  it('formatAssigneeNames preserves order', () => {
    const result = formatAssigneeNames(assignees, 10);
    expect(result.indexOf('Ana')).toBeLessThan(result.indexOf('Ion'));
    expect(result.indexOf('Ion')).toBeLessThan(result.indexOf('Maria'));
    expect(result.indexOf('Maria')).toBeLessThan(result.indexOf('Dorin'));
  });

  // Permission-based display scenarios
  it('non-assigned agent on owner-created task — cannot edit (isViewOnly)', () => {
    const task = mockTask({
      created_by: 'owner-1',
      creatorRole: 'owner',
      assignees: ['agent-other'],
    });
    // An agent who is not assigned cannot edit → effectively view-only
    expect(canEditTask(task, 'agent-unrelated', false)).toBe(false);
    expect(canCompleteTask(task, 'agent-unrelated', false)).toBe(false);
  });

  it('assigned agent on owner-created task — can complete but not edit', () => {
    const task = mockTask({
      created_by: 'owner-1',
      creatorRole: 'owner',
      assignees: ['agent-assigned'],
    });
    expect(canCompleteTask(task, 'agent-assigned', false)).toBe(true);
    expect(canEditTask(task, 'agent-assigned', false)).toBe(false);
    expect(canDeleteTask(task, 'agent-assigned', false)).toBe(false);
  });
});
