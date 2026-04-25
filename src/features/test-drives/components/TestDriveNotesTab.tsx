import { ChevronDown, MessageSquare, Plus } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import type { TestDriveNote } from '@/features/test-drives/hooks/useTestDriveNotes';
import { TestDriveNoteCard } from './TestDriveNoteCard';

const INITIAL_NOTES = 5;
const NOTES_PAGE = 10;

export interface TestDriveNotesTabProps {
  notes: TestDriveNote[];
  isLoading: boolean;
  currentUserId?: string;
  isAddPending: boolean;
  isUpdatePending: boolean;
  isDeletePending: boolean;
  onAdd: (content: string, onSuccess?: () => void) => void;
  onUpdate: (noteId: string, content: string, onSuccess?: () => void) => void;
  onDelete: (noteId: string) => void;
}

export function TestDriveNotesTab({
  notes,
  isLoading,
  currentUserId,
  isAddPending,
  isUpdatePending,
  isDeletePending,
  onAdd,
  onUpdate,
  onDelete,
}: TestDriveNotesTabProps) {
  const [newNote, setNewNote] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [visibleCount, setVisibleCount] = useState(INITIAL_NOTES);

  const visibleNotes = notes.slice(0, visibleCount);
  const hasMore = notes.length > visibleCount;
  const loadMore = () => setVisibleCount((c) => c + NOTES_PAGE);

  const submitNew = () => {
    if (!newNote.trim() || isAddPending) return;
    onAdd(newNote.trim(), () => {
      setNewNote('');
      setInputFocused(false);
    });
  };

  const cancelNew = () => {
    setNewNote('');
    setInputFocused(false);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-5">
        <div className="flex items-center justify-between mb-4 h-8">
          <h3 className="text-sm font-semibold flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-primary" /> Note
          </h3>
          <Button size="sm" className="h-8 text-sm" onClick={() => setInputFocused(true)}>
            <Plus className="h-3.5 w-3.5 mr-1" />
            Notă
          </Button>
        </div>
        <div className="space-y-4">
          {inputFocused ? (
            <div className="space-y-5">
              <Textarea
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="Scrie o notă..."
                className="bg-muted/30"
                rows={3}
                maxLength={2000}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    submitNew();
                  }
                  if (e.key === 'Escape') cancelNew();
                }}
              />
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">{newNote.length}/2000</span>
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" className="h-8" onClick={cancelNew}>
                    Anulează
                  </Button>
                  <Button
                    size="sm"
                    className="h-8"
                    disabled={!newNote.trim() || isAddPending}
                    onClick={submitNew}
                  >
                    {isAddPending ? 'Se adaugă...' : 'Adaugă'}
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setInputFocused(true)}
              className="w-full flex items-center gap-3 rounded-md border border-border/60 bg-muted/30 px-3 h-10 text-sm text-muted-foreground hover:border-border hover:bg-muted/50 transition-colors text-left"
            >
              Scrie o notă...
            </button>
          )}
          <Separator />
          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : notes.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="rounded-full bg-muted p-3">
                <MessageSquare className="h-8 w-8 text-muted-foreground" />
              </div>
              <p className="mt-3 text-sm text-muted-foreground">Nicio notă adăugată.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleNotes.map((note) => (
                <TestDriveNoteCard
                  key={note.id}
                  note={note}
                  isEditing={editingNoteId === note.id}
                  editContent={editingContent}
                  onEditContentChange={setEditingContent}
                  onStartEdit={() => {
                    setEditingNoteId(note.id);
                    setEditingContent(note.content);
                  }}
                  onCancelEdit={() => setEditingNoteId(null)}
                  onSave={() =>
                    onUpdate(note.id, editingContent.trim(), () => setEditingNoteId(null))
                  }
                  onDelete={() => onDelete(note.id)}
                  isSaving={isUpdatePending}
                  isDeleting={isDeletePending}
                  currentUserId={currentUserId}
                />
              ))}
              {hasMore && (
                <div className="flex justify-center pt-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-sm text-muted-foreground hover:text-foreground"
                    onClick={loadMore}
                  >
                    <ChevronDown className="h-3.5 w-3.5 mr-1.5" />
                    Încarcă mai multe ({notes.length - visibleCount} rămase)
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
