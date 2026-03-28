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
import { useCustomerNotes, type CustomerNote } from '@/hooks/useCustomerNotes';
import { useAuth } from '@/hooks/useAuth';
import { formatRelativeDate } from '@/lib/utils';

interface NotesTabProps {
  customerId: string;
  enabled: boolean;
}

export const NotesTab = ({ customerId, enabled }: NotesTabProps) => {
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
  } = useCustomerNotes(customerId, { enabled });

  // Input state
  const [noteInputFocused, setNoteInputFocused] = useState(false);
  const [newNote, setNewNote] = useState('');

  // Edit state
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');

  // Delete confirmation
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);

  const handleSubmit = () => {
    if (!newNote.trim() || addNote.isPending) return;
    addNote.mutate(newNote.trim(), {
      onSuccess: () => {
        setNewNote('');
        setNoteInputFocused(false);
      },
    });
  };

  return (
    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-primary" />
          Note
          {totalCount > 0 && (
            <span className="min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-primary text-primary-foreground text-[11px] font-medium px-1.5">
              {totalCount}
            </span>
          )}
        </h3>
        <Button variant="outline" size="xs" onClick={() => setNoteInputFocused(true)}>
          <Plus className="h-3.5 w-3.5 mr-1" />
          Adaugă notă
        </Button>
      </div>

      {/* Content */}
      <div className="space-y-4">
        {/* Compact expandable input */}
        {noteInputFocused ? (
          <div className="space-y-5">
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
                  handleSubmit();
                }
                if (e.key === 'Escape') {
                  setNewNote('');
                  setNoteInputFocused(false);
                }
              }}
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{newNote.length}/2000</span>
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setNewNote('');
                    setNoteInputFocused(false);
                  }}
                >
                  Anulează
                </Button>
                <Button
                  size="xs"
                  disabled={!newNote.trim() || addNote.isPending}
                  onClick={handleSubmit}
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

        {/* Notes feed — newest first */}
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : totalCount === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <MessageSquare className="h-12 w-12 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">Nicio notă pentru acest client.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {visibleNotes.map((note) => (
              <NoteCard
                key={note.id}
                note={note}
                isOwner={note.created_by === profile?.id}
                isEditing={editingNoteId === note.id}
                editingContent={editingNoteContent}
                onEditingContentChange={setEditingNoteContent}
                onStartEdit={() => {
                  setEditingNoteId(note.id);
                  setEditingNoteContent(note.content);
                }}
                onCancelEdit={() => setEditingNoteId(null)}
                onSaveEdit={() => {
                  updateNote.mutate(
                    { noteId: note.id, content: editingNoteContent.trim() },
                    { onSuccess: () => setEditingNoteId(null) }
                  );
                }}
                isSaving={updateNote.isPending}
                onDelete={() => setDeletingNoteId(note.id)}
              />
            ))}

            {/* Load more */}
            {hasMore && (
              <div className="flex justify-center pt-2">
                <Button variant="ghost" size="xs" onClick={loadMore}>
                  Încarcă mai multe ({totalCount - visibleNotes.length} rămase)
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Delete confirmation */}
      <AlertDialog
        open={!!deletingNoteId}
        onOpenChange={(open) => !open && setDeletingNoteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ștergi nota?</AlertDialogTitle>
            <AlertDialogDescription>Această acțiune nu poate fi anulată.</AlertDialogDescription>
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
    </div>
  );
};

// ── Note Card ──
const NoteCard = ({
  note,
  isOwner,
  isEditing,
  editingContent,
  onEditingContentChange,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  isSaving,
  onDelete,
}: {
  note: CustomerNote;
  isOwner: boolean;
  isEditing: boolean;
  editingContent: string;
  onEditingContentChange: (val: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  isSaving: boolean;
  onDelete: () => void;
}) => {
  return (
    <div className="group py-3 border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md px-3 bg-background">
      {isEditing ? (
        <div className="space-y-5">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
            <span className="font-medium text-foreground">
              {note.author?.full_name || 'Necunoscut'}
            </span>
            <span>·</span>
            <span>{formatRelativeDate(note.created_at)}</span>
          </div>
          <Textarea
            value={editingContent}
            onChange={(e) => onEditingContentChange(e.target.value)}
            rows={3}
            maxLength={2000}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Escape') onCancelEdit();
            }}
          />
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" size="xs" onClick={onCancelEdit}>
              Anulează
            </Button>
            <Button size="xs" disabled={!editingContent.trim() || isSaving} onClick={onSaveEdit}>
              {isSaving ? 'Se salvează...' : 'Salvează'}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">
                {note.author?.full_name || 'Necunoscut'}
              </span>
              <span>·</span>
              <span>{formatRelativeDate(note.created_at)}</span>
              {note.updated_at && note.updated_at !== note.created_at && (
                <span className="italic">(editat)</span>
              )}
            </div>
            {isOwner && (
              <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onStartEdit}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-destructive hover:text-destructive"
                  onClick={onDelete}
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
  );
};
