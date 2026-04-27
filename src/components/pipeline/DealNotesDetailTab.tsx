import { Check, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react';
import { memo, useState } from 'react';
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
import { useAuth } from '@/hooks/useAuth';
import { type DealNote, useDealNotes } from '@/hooks/useDealNotes';
import { formatRelativeDate } from '@/lib/utils';

interface DealNotesDetailTabProps {
  dealId: string;
}

export function DealNotesDetailTab({ dealId }: DealNotesDetailTabProps) {
  const { profile } = useAuth();
  const { notes, isLoading, addNote, updateNote, deleteNote } = useDealNotes(dealId);
  const [noteInputFocused, setNoteInputFocused] = useState(false);
  const [newNote, setNewNote] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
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
    <div className="rounded-xl border border-border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between mb-4 h-8">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-primary" />
          Note
        </h3>
        <Button size="sm" className="h-8 text-sm" onClick={() => setNoteInputFocused(true)}>
          <Plus className="mr-1 h-3.5 w-3.5" />
          Notă
        </Button>
      </div>

      <div className="space-y-4">
        {noteInputFocused ? (
          <div className="space-y-5">
            <Textarea
              value={newNote}
              onChange={(event) => setNewNote(event.target.value)}
              placeholder="Scrie o notă..."
              className="bg-muted/30"
              rows={3}
              maxLength={2000}
              autoFocus
              onKeyDown={(event) => {
                if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                  event.preventDefault();
                  handleSubmit();
                }
                if (event.key === 'Escape') {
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
            <MessageSquare className="mb-3 h-12 w-12 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">Nicio notă pentru acest lead.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {notes.map((note) => (
              <DealNoteCard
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
          </div>
        )}
      </div>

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
              disabled={deleteNote.isPending}
              onClick={(e) => {
                if (!deletingNoteId) return;
                if (deleteNote.isPending) {
                  e.preventDefault();
                  return;
                }
                e.preventDefault();
                deleteNote.mutate(deletingNoteId, {
                  onSuccess: () => setDeletingNoteId(null),
                });
              }}
            >
              {deleteNote.isPending ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const DealNoteCard = memo(function DealNoteCard({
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
  note: DealNote;
  isOwner: boolean;
  isEditing: boolean;
  editingContent: string;
  onEditingContentChange: (value: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  isSaving: boolean;
  onDelete: () => void;
}) {
  return (
    <div className="group py-3 border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md px-3 bg-muted/30">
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
            onChange={(event) => onEditingContentChange(event.target.value)}
            rows={3}
            maxLength={2000}
            autoFocus
            onKeyDown={(event) => {
              if (event.key === 'Escape') onCancelEdit();
            }}
          />
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" size="xs" onClick={onCancelEdit}>
              Anulează
            </Button>
            <Button size="xs" disabled={!editingContent.trim() || isSaving} onClick={onSaveEdit}>
              <Check className="mr-1 h-3.5 w-3.5" />
              {isSaving ? 'Se salvează...' : 'Salvează'}
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
              <span className="truncate font-medium text-foreground">
                {note.author?.full_name || 'Necunoscut'}
              </span>
              <span>·</span>
              <span className="shrink-0">{formatRelativeDate(note.created_at)}</span>
              {note.updated_at && note.updated_at !== note.created_at && (
                <span className="italic">(editat)</span>
              )}
            </div>
            {isOwner && (
              <div className="flex gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  aria-label="Editează nota"
                  onClick={onStartEdit}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-destructive hover:text-destructive"
                  aria-label="Șterge nota"
                  onClick={onDelete}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            )}
          </div>
          <p className="mt-1.5 whitespace-pre-line break-words text-sm">{note.content}</p>
        </>
      )}
    </div>
  );
});
