import { Check, NotebookPen, Pencil, Trash2, X } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { type DealFormValues, type DealNotesState } from '@/hooks/useDealForm';
import { safeFormatDate } from '@/lib/utils';

interface DealNotesTabProps {
  form: UseFormReturn<DealFormValues>;
  notesState: DealNotesState | null;
}

export const DealNotesTab = ({ form, notesState }: DealNotesTabProps) => {
  if (!notesState) {
    return (
      <div className="space-y-4 rounded-md border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <NotebookPen className="h-4 w-4 text-primary" />
          Notițe
        </p>

        <FormField
          control={form.control}
          name="notes"
          render={({ field }) => (
            <FormItem>
              <FormLabel className="text-sm">Notă inițială</FormLabel>
              <FormControl>
                <Textarea
                  {...field}
                  value={field.value ?? ''}
                  placeholder="Scrie o notă pentru acest lead..."
                  rows={4}
                  className="min-h-[104px] resize-none text-sm"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    );
  }

  const {
    notes,
    isLoading,
    newNote,
    setNewNote,
    editingNoteId,
    setEditingNoteId,
    editingNoteContent,
    setEditingNoteContent,
    addNote,
    updateNote,
    deleteNote,
    currentUserId,
  } = notesState;

  return (
    <div className="space-y-4 rounded-md border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
      <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <NotebookPen className="h-4 w-4 text-primary" />
        Notițe
      </p>

      <div className="space-y-2">
        <label className="text-sm font-medium">Adaugă notă</label>
        <Textarea
          value={newNote}
          onChange={(event) => setNewNote(event.target.value)}
          placeholder="Scrie o notă nouă pentru acest lead..."
          rows={4}
          className="min-h-[104px] resize-none text-sm"
        />
        <div className="flex justify-end">
          <Button
            type="button"
            size="sm"
            disabled={!newNote.trim() || addNote.isPending}
            onClick={() => {
              if (!newNote.trim()) return;
              addNote.mutate(newNote.trim(), {
                onSuccess: () => setNewNote(''),
              });
            }}
          >
            {addNote.isPending ? 'Se adaugă...' : 'Adaugă notă'}
          </Button>
        </div>
      </div>

      {isLoading && notes.length === 0 ? (
        <div className="space-y-2">
          <Skeleton className="h-20 w-full rounded-md" />
          <Skeleton className="h-20 w-full rounded-md" />
        </div>
      ) : notes.length > 0 ? (
        <div className="space-y-3">
          {notes.map((note) => (
            <div
              key={note.id}
              className="space-y-2 rounded-md border border-border/60 bg-background/80 p-4"
            >
              {editingNoteId === note.id ? (
                <div className="space-y-2">
                  <Textarea
                    value={editingNoteContent}
                    onChange={(event) => setEditingNoteContent(event.target.value)}
                    rows={4}
                    className="min-h-[104px] resize-none text-sm"
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingNoteId(null);
                        setEditingNoteContent('');
                      }}
                    >
                      <X className="mr-2 h-4 w-4" />
                      Anulează
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!editingNoteContent.trim() || updateNote.isPending}
                      onClick={() => {
                        updateNote.mutate(
                          {
                            noteId: note.id,
                            content: editingNoteContent.trim(),
                          },
                          {
                            onSuccess: () => {
                              setEditingNoteId(null);
                              setEditingNoteContent('');
                            },
                          }
                        );
                      }}
                    >
                      <Check className="mr-2 h-4 w-4" />
                      {updateNote.isPending ? 'Se salvează...' : 'Salvează'}
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="whitespace-pre-line text-sm text-foreground">{note.content}</p>
              )}

              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {note.author?.full_name || 'Necunoscut'} •{' '}
                  {safeFormatDate(note.created_at, 'dd MMM yyyy, HH:mm') || ''}
                  {note.updated_at && note.updated_at !== note.created_at ? ' (editat)' : ''}
                </span>
                {note.created_by === currentUserId && editingNoteId !== note.id && (
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingNoteId(note.id);
                        setEditingNoteContent(note.content);
                      }}
                    >
                      <Pencil className="mr-2 h-4 w-4" />
                      Editează
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => deleteNote.mutate(note.id)}
                      disabled={deleteNote.isPending}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Șterge
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-md border border-dashed border-border/60 bg-background/70 px-4 py-6 text-center text-sm text-muted-foreground">
          Nu există notițe pentru acest lead.
        </div>
      )}
    </div>
  );
};
