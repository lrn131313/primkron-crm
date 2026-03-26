# Notes Section Redesign — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign Notes tab with compact expandable input, chat-style feed (newest first), hover actions, delete confirmation, and relative dates.

**Architecture:** All changes in existing `CustomerDetailsPage.tsx` Notes tab section (lines 1718-1842). New `formatRelativeDate` helper in `src/lib/utils.ts`. One new state variable for delete confirmation. No DB or hook changes.

**Tech Stack:** React, TailwindCSS, shadcn/ui, date-fns

---

### Task 1: Add `formatRelativeDate` helper

**Files:**
- Modify: `src/lib/utils.ts`
- Modify: `src/lib/__tests__/utils.test.ts`

- [ ] **Step 1: Add the helper function to utils.ts**

Add at the end of `src/lib/utils.ts`:

```typescript
export function formatRelativeDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '';
  try {
    const date = typeof dateStr === 'string' ? parseISO(dateStr) : dateStr;
    if (!isValid(date)) return '';
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMin = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMin < 1) return 'acum';
    if (diffMin < 60) return `acum ${diffMin}m`;
    if (diffHours < 24) return `acum ${diffHours}h`;
    if (diffDays < 7) return format(date, 'EEEE, HH:mm', { locale: ro });
    if (date.getFullYear() === now.getFullYear()) return format(date, 'dd MMM, HH:mm', { locale: ro });
    return format(date, 'dd MMM yyyy, HH:mm', { locale: ro });
  } catch {
    return '';
  }
}
```

Note: `parseISO`, `isValid`, `format` are already imported from `date-fns`. Add `import { ro } from 'date-fns/locale';` at the top if not already present.

- [ ] **Step 2: Add tests**

Add to `src/lib/__tests__/utils.test.ts`:

```typescript
import { formatRelativeDate } from '@/lib/utils';

describe('formatRelativeDate', () => {
  it('returns "acum" for dates less than 1 minute ago', () => {
    const now = new Date().toISOString();
    expect(formatRelativeDate(now)).toBe('acum');
  });

  it('returns "acum Xm" for dates less than 1 hour ago', () => {
    const thirtyMinAgo = new Date(Date.now() - 30 * 60000).toISOString();
    expect(formatRelativeDate(thirtyMinAgo)).toBe('acum 30m');
  });

  it('returns "acum Xh" for dates less than 24 hours ago', () => {
    const fiveHoursAgo = new Date(Date.now() - 5 * 3600000).toISOString();
    expect(formatRelativeDate(fiveHoursAgo)).toBe('acum 5h');
  });

  it('returns empty string for null/undefined', () => {
    expect(formatRelativeDate(null)).toBe('');
    expect(formatRelativeDate(undefined)).toBe('');
  });
});
```

- [ ] **Step 3: Run tests**

```bash
npx vitest run src/lib/__tests__/utils.test.ts
```

Expected: all tests pass.

- [ ] **Step 4: Commit**

```bash
git add src/lib/utils.ts src/lib/__tests__/utils.test.ts
git commit -m "feat: add formatRelativeDate helper for notes feed"
```

---

### Task 2: Compact expandable input

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx:231,1718-1748`

- [ ] **Step 1: Add `noteInputFocused` state**

Near line 231 (where `newNote` is declared), add:

```typescript
const [noteInputFocused, setNoteInputFocused] = useState(false);
```

- [ ] **Step 2: Replace the Notes input section**

Replace lines 1721-1748 (the Card wrapper + add note form) with:

```tsx
            <div className="space-y-4">
              {/* Compact expandable input */}
              {noteInputFocused ? (
                <div className="rounded-md border border-primary ring-2 ring-primary/20 bg-background p-3 space-y-3">
                  <Textarea
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="Scrie o notă..."
                    rows={3}
                    maxLength={2000}
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        if (newNote.trim() && !addNote.isPending) {
                          addNote.mutate(newNote.trim(), {
                            onSuccess: () => { setNewNote(''); setNoteInputFocused(false); },
                          });
                        }
                      }
                    }}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">{newNote.length}/2000</span>
                    <div className="flex gap-2">
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => { setNewNote(''); setNoteInputFocused(false); }}
                      >
                        Anulează
                      </Button>
                      <Button
                        size="xs"
                        disabled={!newNote.trim() || addNote.isPending}
                        onClick={() => {
                          if (!newNote.trim()) return;
                          addNote.mutate(newNote.trim(), {
                            onSuccess: () => { setNewNote(''); setNoteInputFocused(false); },
                          });
                        }}
                      >
                        {addNote.isPending ? 'Se adaugă...' : 'Adaugă'}
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setNoteInputFocused(true)}
                  className="w-full flex items-center gap-3 rounded-md border border-border/60 bg-background px-3 h-10 text-sm text-muted-foreground hover:border-border hover:bg-muted/30 transition-colors text-left"
                >
                  Scrie o notă...
                </button>
              )}

              <Separator />
```

- [ ] **Step 3: Verify in browser**

Navigate to `http://localhost:8080/customers/e99e550f-1649-4929-9ae2-4111931589d5#notes`. Click the compact input — it should expand to textarea with buttons. Click "Anulează" — should collapse back.

- [ ] **Step 4: Commit**

```bash
git add src/pages/customers/CustomerDetailsPage.tsx
git commit -m "style: compact expandable input for notes tab"
```

---

### Task 3: Chat-style note cards with hover actions

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx:1752-1838`

- [ ] **Step 1: Replace the notes list section**

Replace the entire notes list (from `{/* Notes list */}` through the closing `</div>` of `space-y-3`) with:

```tsx
              {/* Notes feed — newest first */}
              {notesLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-full" />
                </div>
              ) : customerNotes.length === 0 ? (
                <EmptyTabState icon={MessageSquare} message="Nicio notă pentru acest client." />
              ) : (
                <div className="space-y-2">
                  {customerNotes.map((note) => (
                    <div
                      key={note.id}
                      className="group rounded-md border border-border/40 p-3 hover:border-border/80 transition-colors"
                    >
                      {editingNoteId === note.id ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
                            <span className="font-medium text-foreground">{note.author?.full_name || 'Necunoscut'}</span>
                            <span>·</span>
                            <span>{formatRelativeDate(note.created_at)}</span>
                          </div>
                          <Textarea
                            value={editingNoteContent}
                            onChange={(e) => setEditingNoteContent(e.target.value)}
                            rows={3}
                            maxLength={2000}
                            autoFocus
                          />
                          <div className="flex gap-2 justify-end">
                            <Button variant="ghost" size="xs" onClick={() => setEditingNoteId(null)}>
                              Anulează
                            </Button>
                            <Button
                              size="xs"
                              disabled={!editingNoteContent.trim() || updateNote.isPending}
                              onClick={() => {
                                updateNote.mutate(
                                  { noteId: note.id, content: editingNoteContent.trim() },
                                  { onSuccess: () => setEditingNoteId(null) }
                                );
                              }}
                            >
                              {updateNote.isPending ? 'Se salvează...' : 'Salvează'}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              <span className="font-medium text-foreground">{note.author?.full_name || 'Necunoscut'}</span>
                              <span>·</span>
                              <span>{formatRelativeDate(note.created_at)}</span>
                              {note.updated_at && note.updated_at !== note.created_at && (
                                <span className="italic">(editat)</span>
                              )}
                            </div>
                            {note.created_by === profile?.id && (
                              <div className="flex gap-0.5 opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  onClick={() => {
                                    setEditingNoteId(note.id);
                                    setEditingNoteContent(note.content);
                                  }}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 text-destructive hover:text-destructive"
                                  onClick={() => {
                                    setDeletingNoteId(note.id);
                                  }}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            )}
                          </div>
                          <p className="text-sm mt-1.5 whitespace-pre-line break-words">{note.content}</p>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
```

Note: Remove the `<Card>`, `<CardHeader>`, `<CardContent>` wrappers — notes are now direct content without a card container.

- [ ] **Step 2: Add `formatRelativeDate` import**

Add to the imports at the top of CustomerDetailsPage.tsx:

```typescript
import { cn, safeFormatDate, formatRelativeDate } from '@/lib/utils';
```

- [ ] **Step 3: Verify in browser**

Check that notes display with author bold, relative date, hover icons appear on desktop, and mobile shows icons always.

- [ ] **Step 4: Commit**

```bash
git add src/pages/customers/CustomerDetailsPage.tsx
git commit -m "style: chat-style note cards with hover actions"
```

---

### Task 4: Delete confirmation AlertDialog

**Files:**
- Modify: `src/pages/customers/CustomerDetailsPage.tsx`

- [ ] **Step 1: Add `deletingNoteId` state**

Near line 253 (where `editingNoteId` is declared), add:

```typescript
const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);
```

- [ ] **Step 2: Add AlertDialog after the notes feed closing `</div>`**

After the closing `</div>` of `space-y-4` (end of notes tab content), before `</TabsContent>`, add:

```tsx
              {/* Delete note confirmation */}
              <AlertDialog open={!!deletingNoteId} onOpenChange={(open) => !open && setDeletingNoteId(null)}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Ștergi nota?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Această acțiune nu poate fi anulată.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Anulează</AlertDialogCancel>
                    <AlertDialogAction
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      onClick={() => {
                        if (deletingNoteId) {
                          deleteNote.mutate(deletingNoteId, {
                            onSuccess: () => setDeletingNoteId(null),
                          });
                        }
                      }}
                    >
                      {deleteNote.isPending ? 'Se șterge...' : 'Șterge'}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
```

- [ ] **Step 3: Verify in browser**

Click the trash icon on a note → AlertDialog should appear. Click "Anulează" → dialog closes. Click "Șterge" → note deleted, dialog closes.

- [ ] **Step 4: Commit**

```bash
git add src/pages/customers/CustomerDetailsPage.tsx
git commit -m "feat: delete confirmation dialog for notes"
```

---

### Task 5: TypeScript check + visual verification

**Files:**
- No code changes — verification only

- [ ] **Step 1: Run TypeScript check**

```bash
npx tsc --noEmit
```

Expected: zero errors.

- [ ] **Step 2: Run tests**

```bash
npx vitest run src/lib/__tests__/utils.test.ts
```

Expected: all tests pass.

- [ ] **Step 3: Visual verification**

Using Playwright, verify at 1920x1080 and 375x667:
- Compact input visible, expands on click
- Notes feed with relative dates
- Hover actions appear on desktop
- Actions visible on mobile
- Delete dialog works
- Edit inline works

- [ ] **Step 4: Final commit**

```bash
git add -A
git commit -m "style: notes section redesign — compact input, chat feed, hover actions"
```

---

## Self-Review Checklist

| Spec Section | Task | Status |
|-------------|------|--------|
| Compact input (collapsed/expanded) | Task 2 | Covered |
| Ctrl+Enter submit | Task 2 | Covered |
| Character counter | Task 2 | Covered |
| Chat-style note cards | Task 3 | Covered |
| Hover actions (desktop) | Task 3 | Covered |
| Mobile actions always visible | Task 3 | Covered (`sm:opacity-0 sm:group-hover:opacity-100`) |
| Edit inline | Task 3 | Covered |
| Delete confirmation AlertDialog | Task 4 | Covered |
| Relative dates | Task 1 | Covered |
| Empty state | Task 3 | Covered |
| No KPI cards | — | N/A (not added) |
| Button size xs on detail page | Tasks 2,3 | Covered |
