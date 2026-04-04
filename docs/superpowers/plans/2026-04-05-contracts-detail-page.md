# Contracts Detail Page — L-Frame Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rewrite the Contracts/Documents detail page (`/documente/:id`) to use the L-frame layout matching CustomerDetailsPage, with 4 tabs (Info, Documente, Note, Activitate), new DB statuses, and a `contract_notes` table.

**Architecture:** Clone CustomerDetailsPage's L-frame pattern (sticky header + left sidebar + scrollable main content). Preserve ALL existing functionality — PDF generation/preview, contract snapshot, duplicate, related docs/sales, next-document workflow, status change cascade. Add Note tab with CRUD backed by a new `contract_notes` table.

**Tech Stack:** React 18, Supabase, TailwindCSS, shadcn/ui, TypeScript, Tanstack Query, lucide-react

---

## File Structure

| Action | File | Responsibility |
|--------|------|----------------|
| Create | `supabase/migrations/20260405100000_contract_detail_page.sql` | DB: `contract_notes` table + `trimis`/`reziliat` statuses |
| Create | `src/hooks/useContractNotes.ts` | CRUD hook for contract_notes (mirrors useCustomerNotes) |
| Create | `src/components/contracts/ContractDetailKPIs.tsx` | Context-aware KPI cards for detail page |
| Create | `src/components/contracts/ContractNotesTab.tsx` | Notes tab component (CRUD: add, edit, delete) |
| Create | `src/components/contracts/ContractActivityTab.tsx` | Activity timeline tab (queries activity_log) |
| Create | `src/components/contracts/ContractDocumentsTab.tsx` | PDF preview + download + generate (from existing previzualizare) |
| Create | `src/components/contracts/ContractInfoTab.tsx` | Info tab: document details, customer, car, financial, relations, next-doc |
| Rewrite | `src/pages/contracts/DocumentDetailPage.tsx` | L-frame shell: header, sidebar, tab routing, main padding removal |
| Modify | `src/hooks/useContracts.ts` | Add `trimis`/`reziliat` to CONTRACT_STATUSES and ContractStatus type |

**Key design decisions:**
- The existing `DocumentDetailPage.tsx` (1414 lines) will be completely rewritten — the old layout is incompatible with L-frame
- Tab content is extracted into dedicated components to keep the main page manageable
- Notes tab uses a dedicated `contract_notes` table (same pattern as `customer_notes`), NOT the `contracts.notes` text field (which stays for inline remarks)
- The existing `ActivityTimeline` component from the old page is inlined into `ContractActivityTab` since it's contract-specific
- Route stays `/documente/:id` — no route changes

---

## Task 1: DB Migration — contract_notes table + new statuses

**Files:**
- Create: `supabase/migrations/20260405100000_contract_detail_page.sql`

- [ ] **Step 1: Write the migration file**

```sql
-- 1. Add 'trimis' and 'reziliat' to contract status check constraint
ALTER TABLE public.contracts DROP CONSTRAINT IF EXISTS contracts_status_check;
ALTER TABLE public.contracts ADD CONSTRAINT contracts_status_check
  CHECK (status IN ('draft', 'generated', 'trimis', 'signed', 'cancelled', 'reziliat'));

-- 2. Create contract_notes table (mirrors customer_notes)
CREATE TABLE IF NOT EXISTS contract_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contract_id UUID NOT NULL REFERENCES contracts(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  created_by UUID NOT NULL REFERENCES auth.users(id),
  dealership_id UUID NOT NULL REFERENCES dealerships(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_contract_notes_contract_id ON contract_notes(contract_id);
CREATE INDEX IF NOT EXISTS idx_contract_notes_dealership_id ON contract_notes(dealership_id);
CREATE INDEX IF NOT EXISTS idx_contract_notes_created_by ON contract_notes(created_by);

-- Enable RLS
ALTER TABLE contract_notes ENABLE ROW LEVEL SECURITY;

-- Select: anyone in same dealership
DROP POLICY IF EXISTS "contract_notes_select" ON contract_notes;
CREATE POLICY "contract_notes_select"
  ON contract_notes FOR SELECT
  USING (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Insert: validate contract belongs to same dealership
DROP POLICY IF EXISTS "contract_notes_insert" ON contract_notes;
CREATE POLICY "contract_notes_insert"
  ON contract_notes FOR INSERT
  WITH CHECK (
    dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
    AND created_by = auth.uid()
    AND contract_id IN (
      SELECT id FROM contracts WHERE dealership_id IN (
        SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
      )
    )
  );

-- Update: only own notes
DROP POLICY IF EXISTS "contract_notes_update" ON contract_notes;
CREATE POLICY "contract_notes_update"
  ON contract_notes FOR UPDATE
  USING (created_by = auth.uid())
  WITH CHECK (
    created_by = auth.uid()
    AND dealership_id IN (
      SELECT p.dealership_id FROM profiles p WHERE p.id = auth.uid()
    )
  );

-- Delete: only own notes
DROP POLICY IF EXISTS "contract_notes_delete" ON contract_notes;
CREATE POLICY "contract_notes_delete"
  ON contract_notes FOR DELETE
  USING (created_by = auth.uid());

-- FK to profiles for PostgREST join
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contract_notes_created_by_profiles_fkey') THEN
    ALTER TABLE contract_notes ADD CONSTRAINT contract_notes_created_by_profiles_fkey
      FOREIGN KEY (created_by) REFERENCES profiles(id);
  END IF;
END $$;

-- updated_at trigger
CREATE OR REPLACE FUNCTION update_contract_notes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS contract_notes_updated_at ON contract_notes;
CREATE TRIGGER contract_notes_updated_at
  BEFORE UPDATE ON contract_notes
  FOR EACH ROW
  EXECUTE FUNCTION update_contract_notes_updated_at();
```

- [ ] **Step 2: Push the migration**

Run: `cd /home/lrn/Projects/CRM/dc-t6 && npx supabase db push`
Expected: Migration applies successfully

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260405100000_contract_detail_page.sql
git commit -m "feat(db): add contract_notes table + trimis/reziliat statuses"
```

---

## Task 2: Update CONTRACT_STATUSES in useContracts.ts

**Files:**
- Modify: `src/hooks/useContracts.ts:160-167`

- [ ] **Step 1: Add new statuses to CONTRACT_STATUSES array and type**

In `src/hooks/useContracts.ts`, replace the `CONTRACT_STATUSES` const and `ContractStatus` type:

```typescript
export const CONTRACT_STATUSES = [
  { value: 'draft', label: 'Draft', color: 'gray' },
  { value: 'generated', label: 'Generat', color: 'blue' },
  { value: 'trimis', label: 'Trimis', color: 'cyan' },
  { value: 'signed', label: 'Semnat', color: 'green' },
  { value: 'cancelled', label: 'Anulat', color: 'red' },
  { value: 'reziliat', label: 'Reziliat', color: 'amber' },
] as const;

export type ContractStatus = 'draft' | 'generated' | 'trimis' | 'signed' | 'cancelled' | 'reziliat';
```

- [ ] **Step 2: Update ContractStatusBadge to handle new statuses**

Read `src/components/contracts/ContractStatusBadge.tsx` and add color mappings for `trimis` (cyan) and `reziliat` (amber/orange). The component likely uses a Record mapping — add entries for the two new values.

- [ ] **Step 3: Run tsc**

Run: `cd /home/lrn/Projects/CRM/dc-t6 && npx tsc --noEmit`
Expected: Zero errors

- [ ] **Step 4: Commit**

```bash
git add src/hooks/useContracts.ts src/components/contracts/ContractStatusBadge.tsx
git commit -m "feat(contracts): add trimis and reziliat statuses"
```

---

## Task 3: Create useContractNotes hook

**Files:**
- Create: `src/hooks/useContractNotes.ts`

- [ ] **Step 1: Write the hook**

Clone the pattern from `src/hooks/useCustomerNotes.ts` but for `contract_notes` table. Key differences:
- Uses `contract_id` instead of `customer_id`
- Query key: `['contract-notes', contractId]`
- Activity logging: `entityType: 'contracts'`, `actionType: 'note_added'` / `'note_updated'` / `'note_deleted'`

```typescript
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { logActivity } from '@/lib/activityLogger';
import { useAuth } from './useAuth';

export interface ContractNote {
  id: string;
  contract_id: string;
  content: string;
  created_by: string;
  dealership_id: string;
  created_at: string | null;
  updated_at: string | null;
  author: {
    id: string;
    full_name: string;
    avatar_url: string | null;
  } | null;
}

const NOTES_PAGE_SIZE = 20;

export function useContractNotes(contractId: string | null, options?: { enabled?: boolean }) {
  const { profile } = useAuth();
  const queryClient = useQueryClient();
  const [visibleCount, setVisibleCount] = useState(NOTES_PAGE_SIZE);

  const { data: notes = [], isLoading } = useQuery({
    queryKey: ['contract-notes', contractId],
    queryFn: async () => {
      if (!contractId) return [];
      const { data, error } = await supabase
        .from('contract_notes')
        .select(
          '*, author:profiles!contract_notes_created_by_profiles_fkey(id, full_name, avatar_url)'
        )
        .eq('contract_id', contractId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as ContractNote[];
    },
    enabled: (options?.enabled ?? true) && !!contractId,
  });

  const visibleNotes = notes.slice(0, visibleCount);
  const hasMore = notes.length > visibleCount;
  const loadMore = () => setVisibleCount((prev) => prev + NOTES_PAGE_SIZE);

  const addNote = useMutation({
    mutationFn: async (content: string) => {
      if (!profile?.dealership_id || !profile?.id || !contractId) throw new Error('Date invalide');
      const { data, error } = await supabase
        .from('contract_notes')
        .insert({
          contract_id: contractId,
          dealership_id: profile.dealership_id,
          created_by: profile.id,
          content: content.trim(),
        })
        .select(
          '*, author:profiles!contract_notes_created_by_profiles_fkey(id, full_name, avatar_url)'
        )
        .single();
      if (error) throw error;
      return data as ContractNote;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contract-notes', contractId] });
      toast.success('Notă adăugată');
      logActivity({
        actionType: 'note_added',
        entityType: 'contracts',
        entityId: contractId || undefined,
        description: 'Notă adăugată la document',
      });
    },
    onError: (err: Error) => toast.error(err.message || 'Eroare la adăugarea notei'),
  });

  const updateNote = useMutation({
    mutationFn: async ({ id, content }: { id: string; content: string }) => {
      const { data, error } = await supabase
        .from('contract_notes')
        .update({ content: content.trim() })
        .eq('id', id)
        .select(
          '*, author:profiles!contract_notes_created_by_profiles_fkey(id, full_name, avatar_url)'
        )
        .single();
      if (error) throw error;
      return data as ContractNote;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contract-notes', contractId] });
      toast.success('Notă actualizată');
    },
    onError: (err: Error) => toast.error(err.message || 'Eroare la actualizarea notei'),
  });

  const deleteNote = useMutation({
    mutationFn: async (noteId: string) => {
      const { error } = await supabase.from('contract_notes').delete().eq('id', noteId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contract-notes', contractId] });
      toast.success('Notă ștearsă');
    },
    onError: (err: Error) => toast.error(err.message || 'Eroare la ștergerea notei'),
  });

  return {
    notes,
    visibleNotes,
    hasMore,
    loadMore,
    totalCount: notes.length,
    isLoading,
    addNote,
    updateNote,
    deleteNote,
  };
}
```

- [ ] **Step 2: Run tsc**

Run: `cd /home/lrn/Projects/CRM/dc-t6 && npx tsc --noEmit`
Expected: Zero errors (or Supabase types issue — if `contract_notes` not in generated types, add a manual type assertion)

- [ ] **Step 3: Commit**

```bash
git add src/hooks/useContractNotes.ts
git commit -m "feat(contracts): add useContractNotes hook"
```

---

## Task 4: Create ContractNotesTab component

**Files:**
- Create: `src/components/contracts/ContractNotesTab.tsx`
- Reference: `src/components/customers/NotesTab.tsx`

- [ ] **Step 1: Write the component**

Clone the pattern from `NotesTab.tsx`. Props: `contractId: string`, `enabled: boolean`. Uses `useContractNotes` hook. Identical UI: add note textarea, note cards with edit/delete, pagination ("Arată mai multe").

```typescript
import { useState } from 'react';
import { Check, MessageSquare, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useContractNotes, type ContractNote } from '@/hooks/useContractNotes';
import { useAuth } from '@/hooks/useAuth';
import { formatRelativeDate } from '@/lib/utils';

interface ContractNotesTabProps {
  contractId: string;
  enabled: boolean;
}

export const ContractNotesTab = ({ contractId, enabled }: ContractNotesTabProps) => {
  const { profile } = useAuth();
  const {
    visibleNotes,
    hasMore,
    loadMore,
    totalCount,
    isLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useContractNotes(contractId, { enabled });

  const [noteInputFocused, setNoteInputFocused] = useState(false);
  const [newNote, setNewNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);

  const handleAdd = () => {
    if (!newNote.trim()) return;
    addNote.mutate(newNote, {
      onSuccess: () => {
        setNewNote('');
        setNoteInputFocused(false);
      },
    });
  };

  const handleUpdate = () => {
    if (!editingNoteId || !editingNoteContent.trim()) return;
    updateNote.mutate(
      { id: editingNoteId, content: editingNoteContent },
      { onSuccess: () => setEditingNoteId(null) }
    );
  };

  const handleDelete = () => {
    if (!deletingNoteId) return;
    deleteNote.mutate(deletingNoteId, {
      onSuccess: () => setDeletingNoteId(null),
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Add note */}
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-4">
        <Textarea
          placeholder="Adaugă o notă..."
          value={newNote}
          onChange={(e) => setNewNote(e.target.value)}
          onFocus={() => setNoteInputFocused(true)}
          className="min-h-[60px] resize-none"
        />
        {(noteInputFocused || newNote.trim()) && (
          <div className="flex justify-end gap-2 mt-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setNewNote('');
                setNoteInputFocused(false);
              }}
            >
              Anulează
            </Button>
            <Button
              size="sm"
              disabled={!newNote.trim() || addNote.isPending}
              onClick={handleAdd}
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Adaugă
            </Button>
          </div>
        )}
      </div>

      {/* Notes list */}
      {visibleNotes.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
          <MessageSquare className="h-8 w-8 mb-2 opacity-40" />
          <p className="text-sm">Nicio notă adăugată</p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleNotes.map((note) => {
            const isOwn = note.created_by === profile?.id;
            const isEditing = editingNoteId === note.id;

            return (
              <div
                key={note.id}
                className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-4"
              >
                {isEditing ? (
                  <div className="space-y-2">
                    <Textarea
                      value={editingNoteContent}
                      onChange={(e) => setEditingNoteContent(e.target.value)}
                      className="min-h-[60px] resize-none"
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingNoteId(null)}
                      >
                        <X className="h-3.5 w-3.5 mr-1" />
                        Anulează
                      </Button>
                      <Button
                        size="sm"
                        disabled={!editingNoteContent.trim() || updateNote.isPending}
                        onClick={handleUpdate}
                      >
                        <Check className="h-3.5 w-3.5 mr-1" />
                        Salvează
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-sm whitespace-pre-line break-words">{note.content}</p>
                    <Separator className="my-2" />
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span className="font-medium">
                          {note.author?.full_name || 'Necunoscut'}
                        </span>
                        <span>·</span>
                        <span>{formatRelativeDate(note.created_at)}</span>
                      </div>
                      {isOwn && (
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => {
                              setEditingNoteId(note.id);
                              setEditingNoteContent(note.content);
                            }}
                          >
                            <Pencil className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-destructive hover:text-destructive"
                            onClick={() => setDeletingNoteId(note.id)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}

          {hasMore && (
            <Button variant="ghost" className="w-full" onClick={loadMore}>
              Arată mai multe ({totalCount - visibleNotes.length} rămase)
            </Button>
          )}
        </div>
      )}

      {/* Delete confirmation */}
      <AlertDialog open={!!deletingNoteId} onOpenChange={() => setDeletingNoteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Șterge nota</AlertDialogTitle>
            <AlertDialogDescription>
              Sigur vrei să ștergi această notă? Acțiunea este ireversibilă.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDelete}
            >
              Șterge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
```

- [ ] **Step 2: Run tsc**

Run: `cd /home/lrn/Projects/CRM/dc-t6 && npx tsc --noEmit`
Expected: Zero errors

- [ ] **Step 3: Commit**

```bash
git add src/components/contracts/ContractNotesTab.tsx
git commit -m "feat(contracts): add ContractNotesTab component"
```

---

## Task 5: Create ContractActivityTab component

**Files:**
- Create: `src/components/contracts/ContractActivityTab.tsx`

- [ ] **Step 1: Write the component**

Query `activity_log` for `entity_type='contracts'` and `entity_id=contractId`. Display as vertical timeline. Reuse the same pattern as the existing `ActivityTimeline` from the old `DocumentDetailPage.tsx` (lines 1341-1412).

```typescript
import { History } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/integrations/supabase/client';
import { cn, safeFormatDate } from '@/lib/utils';

interface ContractActivityTabProps {
  contractId: string;
  enabled: boolean;
}

const ACTION_LABELS: Record<string, { label: string; color: string }> = {
  contract_created: { label: 'Document creat', color: 'bg-blue-500' },
  contracts_created: { label: 'Document creat', color: 'bg-blue-500' },
  contract_updated: { label: 'Document actualizat', color: 'bg-amber-500' },
  contracts_updated: { label: 'Document actualizat', color: 'bg-amber-500' },
  contract_signed: { label: 'Document semnat', color: 'bg-green-500' },
  contracts_signed: { label: 'Document semnat', color: 'bg-green-500' },
  contract_deleted: { label: 'Document șters', color: 'bg-red-500' },
  contracts_deleted: { label: 'Document șters', color: 'bg-red-500' },
  contract_status_changed: { label: 'Status schimbat', color: 'bg-amber-500' },
  status_changed: { label: 'Status schimbat', color: 'bg-amber-500' },
  note_added: { label: 'Notă adăugată', color: 'bg-purple-500' },
  pdf_generated: { label: 'PDF generat', color: 'bg-indigo-500' },
  pdf_downloaded: { label: 'PDF descărcat', color: 'bg-cyan-500' },
};

export const ContractActivityTab = ({ contractId, enabled }: ContractActivityTabProps) => {
  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['document-activity-log', contractId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('activity_log')
        .select(
          'id, action_type, entity_type, entity_id, description, user_name, created_at, metadata'
        )
        .eq('entity_id', contractId)
        .eq('entity_type', 'contracts')
        .not(
          'description',
          'in',
          '("Updated contracts","Created new contracts","Deleted contracts")'
        )
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data || [];
    },
    enabled: enabled && !!contractId,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
        <History className="h-8 w-8 mb-2 opacity-40" />
        <p className="text-sm">Nicio activitate înregistrată</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {entries.map((entry) => {
        const actionInfo = ACTION_LABELS[entry.action_type] || {
          label: entry.action_type,
          color: 'bg-gray-500',
        };
        return (
          <div key={entry.id} className="flex gap-3">
            <div className="flex flex-col items-center">
              <div className={cn('w-2 h-2 rounded-full mt-2 shrink-0', actionInfo.color)} />
              <div className="w-px flex-1 bg-border" />
            </div>
            <div className="pb-4 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-medium">{actionInfo.label}</span>
                {entry.user_name && (
                  <span className="text-xs text-muted-foreground">de {entry.user_name}</span>
                )}
              </div>
              {entry.description && (
                <p className="text-xs text-muted-foreground mt-0.5 break-words">
                  {entry.description}
                </p>
              )}
              <p className="text-xs text-muted-foreground mt-1">
                {safeFormatDate(entry.created_at, 'dd MMM yyyy, HH:mm')}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
};
```

- [ ] **Step 2: Run tsc**

Run: `cd /home/lrn/Projects/CRM/dc-t6 && npx tsc --noEmit`
Expected: Zero errors

- [ ] **Step 3: Commit**

```bash
git add src/components/contracts/ContractActivityTab.tsx
git commit -m "feat(contracts): add ContractActivityTab component"
```

---

## Task 6: Create ContractDocumentsTab component

**Files:**
- Create: `src/components/contracts/ContractDocumentsTab.tsx`

- [ ] **Step 1: Write the component**

Extract the existing PDF preview functionality from the old `DocumentDetailPage.tsx` (lines 897-990). Props: contract object, pdfGenerator, pdfPreview mutate functions.

```typescript
import { Download, ExternalLink, Eye, FileOutput, FileText, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Contract, ContractType } from '@/hooks/useContracts';

interface ContractDocumentsTabProps {
  contract: Contract;
  canGeneratePdf: boolean;
  hasPdf: boolean;
  pdfGenerator: {
    mutate: (args: { contractId: string; documentType: ContractType }) => void;
    isPending: boolean;
  };
  pdfPreview: {
    mutate: (args: { contractId: string; documentType: ContractType }) => void;
    isPending: boolean;
  };
}

export const ContractDocumentsTab = ({
  contract,
  canGeneratePdf,
  hasPdf,
  pdfGenerator,
  pdfPreview,
}: ContractDocumentsTabProps) => {
  return (
    <div className="space-y-5">
      {/* PDF Actions bar */}
      <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            Document PDF
          </h3>
          <div className="flex items-center gap-2">
            {hasPdf && (
              <>
                <Button asChild variant="outline" size="sm">
                  <a href={contract.pdf_url!} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                    Deschide
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href={contract.pdf_url!} download>
                    <Download className="h-3.5 w-3.5 mr-1.5" />
                    Descarcă
                  </a>
                </Button>
              </>
            )}
            {canGeneratePdf && (
              <Button
                variant={hasPdf ? 'outline' : 'default'}
                size="sm"
                disabled={pdfGenerator.isPending}
                onClick={() =>
                  pdfGenerator.mutate({
                    contractId: contract.id,
                    documentType: contract.document_type,
                  })
                }
              >
                {pdfGenerator.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : hasPdf ? (
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                ) : (
                  <FileOutput className="h-3.5 w-3.5 mr-1.5" />
                )}
                {pdfGenerator.isPending
                  ? 'Se generează...'
                  : hasPdf
                    ? 'Regenerează'
                    : 'Generează PDF'}
              </Button>
            )}
            {canGeneratePdf && (
              <Button
                variant="ghost"
                size="sm"
                disabled={pdfPreview.isPending}
                onClick={() =>
                  pdfPreview.mutate({
                    contractId: contract.id,
                    documentType: contract.document_type,
                  })
                }
              >
                {pdfPreview.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Eye className="h-3.5 w-3.5 mr-1.5" />
                )}
                Previzualizare
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* PDF Preview iframe */}
      {hasPdf ? (
        <div className="rounded-xl border border-border overflow-hidden">
          <iframe
            src={contract.pdf_url!}
            className="w-full min-h-[600px]"
            title={`PDF - ${contract.contract_number}`}
          />
        </div>
      ) : canGeneratePdf ? (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <FileOutput className="h-12 w-12 mb-4 opacity-30" />
          <p className="text-sm mb-2">PDF-ul nu a fost generat încă</p>
          <Button
            variant="default"
            disabled={pdfGenerator.isPending}
            onClick={() =>
              pdfGenerator.mutate({
                contractId: contract.id,
                documentType: contract.document_type,
              })
            }
          >
            {pdfGenerator.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : (
              <FileOutput className="h-4 w-4 mr-2" />
            )}
            Generează PDF
          </Button>
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
          <FileText className="h-8 w-8 mb-2 opacity-40" />
          <p className="text-sm">Generarea PDF nu este disponibilă pentru acest tip de document.</p>
        </div>
      )}
    </div>
  );
};
```

- [ ] **Step 2: Run tsc**

Run: `cd /home/lrn/Projects/CRM/dc-t6 && npx tsc --noEmit`
Expected: Zero errors

- [ ] **Step 3: Commit**

```bash
git add src/components/contracts/ContractDocumentsTab.tsx
git commit -m "feat(contracts): add ContractDocumentsTab component"
```

---

## Task 7: Create ContractInfoTab component

**Files:**
- Create: `src/components/contracts/ContractInfoTab.tsx`

- [ ] **Step 1: Write the component**

This is the largest tab. It combines content from the old Detalii tab (lines 641-895) + Relații tab (lines 992-1090) + next-document callout. Uses the 2-column grid layout pattern from CustomerDetailsPage Info tab: `grid grid-cols-1 lg:grid-cols-[1fr_360px]`.

**Left column:** Document info card, Customer card, Car card, Financial card, Test drive card (for test_drive type), Notes (the text field `contract.notes`, not the CRUD notes)
**Right column:** Related docs card, Related sales card, Next document callout, Contract snapshot button

Props needed: contract (full object), snapshot, relatedDocs, relatedSales, onNavigateToGenerator, onShowSnapshot.

The component must import and use: `ContractStatusBadge`, `ContractTypeBadge`, `getContractTypeInfo`, `NEXT_DOCUMENT_MAP`, `PAYMENT_LABELS`, `InfoRow` helper, Link for cross-links. All of these currently exist in the old `DocumentDetailPage.tsx` — the plan moves them into this component (or a shared utils).

```typescript
// Full implementation in step — see DocumentDetailPage.tsx lines 152-193 for NEXT_DOCUMENT_MAP + PAYMENT_LABELS,
// lines 641-1090 for the actual tab content. Reorganize into 2-column grid.
// Left: cards for document info, customer, car, financial, test drive, notes text
// Right: related documents, related sales, next-document suggestion, snapshot
```

**Key details to preserve from old code:**
- `InfoRow` helper component (label/value rows)
- `NEXT_DOCUMENT_MAP` for document sequence workflow
- `PAYMENT_LABELS` for payment method display
- Customer info with CNP/CUI, representative fields, address
- Car info with VIN, engine, transmission, color, mileage
- Financial info with sale_price, down_payment, rest, payment method, discount
- Test drive info (for test_drive document type)
- Related documents list with ContractTypeBadge + ContractStatusBadge
- Related sales list with status badge + car info
- Contract snapshot link (when status=signed)
- Inline `contract.notes` display

**IMPORTANT:** The actual implementation must read the old `DocumentDetailPage.tsx` and copy the content exactly — don't rewrite from memory. Clone the JSX for each card, adapting to the new 2-column layout.

- [ ] **Step 2: Run tsc**

Run: `cd /home/lrn/Projects/CRM/dc-t6 && npx tsc --noEmit`
Expected: Zero errors

- [ ] **Step 3: Commit**

```bash
git add src/components/contracts/ContractInfoTab.tsx
git commit -m "feat(contracts): add ContractInfoTab component"
```

---

## Task 8: Create ContractDetailKPIs component

**Files:**
- Create: `src/components/contracts/ContractDetailKPIs.tsx`

- [ ] **Step 1: Write the component**

Spec KPIs for default (info) tab: Tip contract, Data generare, Data semnare, Valoare contract. Use the same card style as `CustomerDetailKPIs.tsx` — icon with colored background + value + label.

```typescript
import { Calendar, CreditCard, FileCheck, FileText } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { getContractTypeInfo, type Contract } from '@/hooks/useContracts';
import { safeFormatDate } from '@/lib/utils';

interface ContractDetailKPIsProps {
  contract: Contract;
  notesCount: number;
}

export const ContractDetailKPIs = ({ contract, notesCount }: ContractDetailKPIsProps) => {
  const typeInfo = getContractTypeInfo(contract.document_type);

  const formatCurrency = (value: number | null | undefined) => {
    if (value == null || value === 0) return '—';
    return new Intl.NumberFormat('ro-RO', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 0,
    }).format(value);
  };

  const kpis = [
    {
      label: 'Tip contract',
      value: typeInfo.label,
      icon: FileText,
      iconBg: 'bg-blue-100 dark:bg-blue-950',
      iconColor: 'text-blue-600',
    },
    {
      label: 'Data generare',
      value: safeFormatDate(contract.created_at, 'dd MMM yyyy') || '—',
      icon: Calendar,
      iconBg: 'bg-amber-100 dark:bg-amber-950',
      iconColor: 'text-amber-600',
    },
    {
      label: 'Data semnare',
      value: contract.signed_date
        ? safeFormatDate(contract.signed_date, 'dd MMM yyyy')
        : '—',
      icon: FileCheck,
      iconBg: contract.signed_date
        ? 'bg-green-100 dark:bg-green-950'
        : 'bg-gray-100 dark:bg-gray-900',
      iconColor: contract.signed_date ? 'text-green-600' : 'text-gray-400',
    },
    {
      label: 'Valoare contract',
      value: formatCurrency(contract.sale_price),
      icon: CreditCard,
      iconBg: 'bg-emerald-100 dark:bg-emerald-950',
      iconColor: 'text-emerald-600',
    },
  ];

  return (
    <div className="grid gap-3 grid-cols-2 sm:grid-cols-4 px-4 pt-5 mb-5">
      {kpis.map((kpi) => (
        <Card key={kpi.label} className="transition-shadow">
          <CardContent className="pt-4 pb-4 px-4">
            <div className="flex items-center gap-3">
              <div className={`rounded-md p-2 ${kpi.iconBg}`}>
                <kpi.icon className={`h-5 w-5 ${kpi.iconColor}`} />
              </div>
              <div className="min-w-0">
                <p className="text-base font-bold leading-tight tabular-nums truncate">
                  {kpi.value}
                </p>
                <p className="text-xs text-muted-foreground leading-tight">{kpi.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
```

- [ ] **Step 2: Run tsc**

Run: `cd /home/lrn/Projects/CRM/dc-t6 && npx tsc --noEmit`
Expected: Zero errors

- [ ] **Step 3: Commit**

```bash
git add src/components/contracts/ContractDetailKPIs.tsx
git commit -m "feat(contracts): add ContractDetailKPIs component"
```

---

## Task 9: Rewrite DocumentDetailPage.tsx — L-frame layout

**Files:**
- Rewrite: `src/pages/contracts/DocumentDetailPage.tsx`

This is the main task. The page orchestrates: L-frame layout, sticky header, left sidebar, tab routing, data fetching, dialogs. ALL existing functionality must be preserved.

- [ ] **Step 1: Read CustomerDetailsPage for exact L-frame structure**

Read `src/pages/customers/CustomerDetailsPage.tsx` lines 529-900 for the exact CSS classes and layout structure. The new page must use identical:
- Sticky header: `sticky top-0 z-10 bg-background px-3 md:px-6 pt-3 md:pt-6 pb-3 md:pb-5 border-b border-border/40`
- Body: `flex flex-1 min-h-0 overflow-x-clip`
- Desktop sidebar: `hidden lg:flex flex-col w-44 shrink-0 border-r bg-background` → `nav sticky top-[77px] flex flex-col pb-3 pt-5 px-3 max-h-[calc(100vh-77px-56px)] overflow-y-auto`
- Mobile nav: `lg:hidden shrink-0 border-b bg-background px-3 py-2` → Sheet drawer
- Content: `flex-1 min-w-0 flex flex-col` → `flex-1 min-h-0 overflow-y-auto flex flex-col` with `scrollbarGutter: 'stable'`
- Main padding removal useEffect (identical to CustomerDetailsPage lines 186-217)
- Sidebar collapse state in localStorage (`contract-nav-collapsed`)

- [ ] **Step 2: Write the complete page component**

The page structure:

```
Root: div.flex-1.flex.flex-col
├── Sticky Header
│   ├── Left: ← back + ContractTypeBadge + "Type — Client" title
│   └── Right: Status Select + Actions dropdown + "Descarcă PDF" primary button
├── Body: div.flex.flex-1.min-h-0.overflow-x-clip
│   ├── Desktop Sidebar (w-44)
│   │   └── General section: Info, Documente, Note (count badge), Activitate
│   ├── Main Content
│   │   ├── Mobile nav drawer
│   │   ├── ContractDetailKPIs
│   │   └── Tabs (controlled, no TabsList)
│   │       ├── info → ContractInfoTab
│   │       ├── documente → ContractDocumentsTab
│   │       ├── note → ContractNotesTab
│   │       └── activitate → ContractActivityTab
├── Delete AlertDialog
├── Edit ContractFormDialog
└── Snapshot Dialog
```

**Header spec:**
- Back button → navigates to `/documente/lista`
- `ContractTypeBadge` + title: `"{TypeInfo.label} — {CustomerName}"`
- Status Select with colored trigger (same pattern as CustomerDetailsPage)
- Actions dropdown: Editează (opens dialog), Duplică, separator, Șterge (destructive, last)
- Primary button: "Descarcă PDF" (if hasPdf: `<a href download>`, if canGeneratePdf and !hasPdf: generate then download)

**Sidebar sections:**
```typescript
const SIDEBAR_SECTIONS = [
  {
    key: 'general',
    label: 'General',
    items: [
      { id: 'info', label: 'Info', Icon: Info },
      { id: 'documente', label: 'Documente', Icon: FileText },
      { id: 'note', label: 'Note', Icon: MessageSquare, count: notesCount },
      { id: 'activitate', label: 'Activitate', Icon: History },
    ],
  },
];
```

**Data hooks:**
- `useContract(id)` — main data
- `useContractSnapshot(id)` — snapshot for signed contracts
- `useContracts({ customerId, carId })` — related docs
- `useContractNotes(id)` — notes count for sidebar badge
- `useUpdateContract()`, `useDeleteContract()` — mutations
- `usePdfGenerator()`, `usePdfPreview()` — PDF actions
- Related sales query (same as existing — inline useQuery)

**Tab hashes:** `['info', 'documente', 'note', 'activitate']`, default `'info'`

**IMPORTANT implementation notes:**
- Status trigger colors: add `cyan` for `trimis` and `amber` for `reziliat` to the `statusTriggerColors` record
- The `mainStyleRef` + `useEffect` for removing main padding MUST be identical to CustomerDetailsPage
- Hash-based navigation with `navigate('#tab', { replace: true })`
- `useEffect` to set `#info` in URL if no hash present
- Sidebar collapse state in `localStorage` key `contract-nav-collapsed`

- [ ] **Step 3: Run tsc**

Run: `cd /home/lrn/Projects/CRM/dc-t6 && npx tsc --noEmit`
Expected: Zero errors

- [ ] **Step 4: Verify in browser**

Run: Navigate to `http://localhost:8080/documente/{some-id}` and verify:
1. L-frame layout matches CustomerDetailsPage
2. Sticky header with back arrow, title, status dropdown, actions
3. Left sidebar with 4 items (Info, Documente, Note, Activitate)
4. KPI cards show correct data
5. All 4 tabs render correctly
6. Mobile drawer works (resize browser < 1024px)
7. PDF preview works in Documente tab
8. Status change works
9. Edit dialog opens and saves
10. Delete dialog works
11. Console shows zero errors

- [ ] **Step 5: Commit**

```bash
git add src/pages/contracts/DocumentDetailPage.tsx
git commit -m "feat(contracts): rewrite detail page to L-frame layout"
```

---

## Task 10: Verify all preserved features

- [ ] **Step 1: Verify PDF generation**

Navigate to a contract that supports PDF (cvcs, cvc_cadru, oferta, pvr). Go to Documente tab. Click "Generează PDF". Verify it generates and the iframe shows the PDF.

- [ ] **Step 2: Verify status cascade**

Change a sales contract (cvcs) status to "signed". Verify the car cascade triggers (car marked sold). Revert status — verify reverse cascade.

- [ ] **Step 3: Verify contract snapshot**

On a signed contract, verify "Vezi datele de la semnare" link appears in Info tab and opens the snapshot dialog.

- [ ] **Step 4: Verify duplicate action**

Click "Duplică" in Actions dropdown. Verify it navigates to `/documente/lista` with the duplicate state.

- [ ] **Step 5: Verify related documents/sales**

In Info tab, verify related documents and sales show correctly with clickable links.

- [ ] **Step 6: Verify next document suggestion**

On a signed contract with a next step (e.g., signed oferta → cvcs), verify the "Următorul pas" callout appears.

- [ ] **Step 7: Verify Notes tab CRUD**

Go to Note tab. Add a note, edit it, delete it. Verify toast messages and badge count updates in sidebar.

- [ ] **Step 8: Verify Activity tab**

Go to Activitate tab. Verify activity entries show for status changes, updates, PDF generation.

- [ ] **Step 9: Run full tsc check**

Run: `cd /home/lrn/Projects/CRM/dc-t6 && npx tsc --noEmit`
Expected: Zero errors

---

## Summary of preserved features (checklist)

All of these must work after the rewrite:

- [ ] Status change with dropdown (draft → generated → trimis → signed → cancelled → reziliat)
- [ ] Status cascade on sign (car sold) and reverse cascade on revert
- [ ] Contract snapshot creation on sign + "Vezi datele de la semnare" dialog
- [ ] PDF generation (cvcs, cvc_cadru, oferta, pvr types)
- [ ] PDF preview in iframe
- [ ] PDF download link
- [ ] Quick preview action
- [ ] Edit via ContractFormDialog
- [ ] Duplicate document action
- [ ] Delete with confirmation dialog
- [ ] Next document suggestion callout (NEXT_DOCUMENT_MAP)
- [ ] Related documents display with type/status badges
- [ ] Related sales display
- [ ] Cross-links: customer link, car link, sale link
- [ ] Activity timeline (now in Activitate tab instead of sidebar)
- [ ] All contract types supported (cvcs, test_drive, cvc_cadru, oferta, anexa_spec, ditl_inreg, ditl_scot, atestare, pvr)
- [ ] Financial info display (sale_price, down_payment, payment_method, discount)
- [ ] Test drive info display (for test_drive document type)
- [ ] Mobile responsive layout (Sheet drawer for nav)
- [ ] NEW: Notes CRUD (add, edit, delete with contract_notes table)
- [ ] NEW: `trimis` and `reziliat` statuses
