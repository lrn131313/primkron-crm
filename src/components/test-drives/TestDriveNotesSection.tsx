import { useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { Check, Pencil, Trash2, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { type TestDriveNote, useTestDriveNotes } from '@/hooks/useTestDriveNotes';
import { safeFormatDate } from '@/lib/utils';
import type { TestDrivePageFormValues } from '@/hooks/useTestDriveForm';

interface TestDriveNotesSectionProps {
  form: UseFormReturn<TestDrivePageFormValues>;
  testDriveId?: string;
  isEditMode: boolean;
}

export function TestDriveNotesSection({
  form,
  testDriveId,
  isEditMode,
}: TestDriveNotesSectionProps) {
  const { profile } = useAuth();
  const {
    notes: existingNotes,
    isLoading: notesLoading,
    addNote,
    updateNote,
    deleteNote,
  } = useTestDriveNotes(isEditMode && testDriveId ? testDriveId : null, 'note');
  const {
    notes: existingFeedback,
    isLoading: feedbackLoading,
    addNote: addFeedback,
    updateNote: updateFeedbackNote,
    deleteNote: deleteFeedback,
  } = useTestDriveNotes(isEditMode && testDriveId ? testDriveId : null, 'feedback');

  const [newNoteText, setNewNoteText] = useState('');
  const [newFeedbackText, setNewFeedbackText] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editingNoteContent, setEditingNoteContent] = useState('');
  const [editingFeedbackId, setEditingFeedbackId] = useState<string | null>(null);
  const [editingFeedbackContent, setEditingFeedbackContent] = useState('');

  return (
    <div className="space-y-4 rounded-xl border border-border/40 bg-gradient-to-b from-muted/30 to-transparent p-5">
      <p className="text-sm font-semibold text-foreground flex items-center gap-2">
        <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
          2
        </span>
        Observații &amp; Feedback
      </p>

      {isEditMode ? (
        <div className="space-y-6">
          <div className="space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Observații
            </h3>
            <Textarea
              value={newNoteText}
              onChange={(e) => setNewNoteText(e.target.value)}
              placeholder="Scrie o notă nouă..."
              rows={3}
              className="text-sm"
            />
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                className="h-9"
                disabled={!newNoteText.trim() || addNote.isPending}
                onClick={() => {
                  if (!newNoteText.trim()) return;
                  addNote.mutate(newNoteText.trim(), {
                    onSuccess: () => setNewNoteText(''),
                  });
                }}
              >
                {addNote.isPending ? 'Se adaugă...' : 'Adaugă notă'}
              </Button>
            </div>
            {notesLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : (
              existingNotes.length > 0 && (
                <div className="space-y-2">
                  {existingNotes.map((note) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      isEditing={editingNoteId === note.id}
                      editContent={editingNoteContent}
                      onEditContentChange={setEditingNoteContent}
                      onStartEdit={() => {
                        setEditingNoteId(note.id);
                        setEditingNoteContent(note.content);
                      }}
                      onCancelEdit={() => setEditingNoteId(null)}
                      onSave={() => {
                        updateNote.mutate(
                          {
                            noteId: note.id,
                            content: editingNoteContent.trim(),
                          },
                          { onSuccess: () => setEditingNoteId(null) }
                        );
                      }}
                      onDelete={() => deleteNote.mutate(note.id)}
                      isSaving={updateNote.isPending}
                      isDeleting={deleteNote.isPending}
                    />
                  ))}
                </div>
              )
            )}
          </div>

          <div className="space-y-3">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Feedback client
            </h3>
            <Textarea
              value={newFeedbackText}
              onChange={(e) => setNewFeedbackText(e.target.value)}
              placeholder="Ce a spus clientul..."
              rows={3}
              className="text-sm"
            />
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                className="h-9"
                disabled={!newFeedbackText.trim() || addFeedback.isPending}
                onClick={() => {
                  if (!newFeedbackText.trim()) return;
                  addFeedback.mutate(newFeedbackText.trim(), {
                    onSuccess: () => setNewFeedbackText(''),
                  });
                }}
              >
                {addFeedback.isPending ? 'Se adaugă...' : 'Adaugă feedback'}
              </Button>
            </div>
            {feedbackLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : (
              existingFeedback.length > 0 && (
                <div className="space-y-2">
                  {existingFeedback.map((note) => (
                    <NoteCard
                      key={note.id}
                      note={note}
                      isEditing={editingFeedbackId === note.id}
                      editContent={editingFeedbackContent}
                      onEditContentChange={setEditingFeedbackContent}
                      onStartEdit={() => {
                        setEditingFeedbackId(note.id);
                        setEditingFeedbackContent(note.content);
                      }}
                      onCancelEdit={() => setEditingFeedbackId(null)}
                      onSave={() => {
                        updateFeedbackNote.mutate(
                          {
                            noteId: note.id,
                            content: editingFeedbackContent.trim(),
                          },
                          { onSuccess: () => setEditingFeedbackId(null) }
                        );
                      }}
                      onDelete={() => deleteFeedback.mutate(note.id)}
                      isSaving={updateFeedbackNote.isPending}
                      isDeleting={deleteFeedback.isPending}
                    />
                  ))}
                </div>
              )
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <FormField
            control={form.control}
            name="notes"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  Observații
                </h3>
                <FormControl>
                  <Textarea
                    placeholder="Observații adiționale..."
                    className="resize-none text-sm"
                    rows={3}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="customer_feedback"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                  Feedback client
                </h3>
                <FormControl>
                  <Textarea
                    placeholder="Ce a spus clientul despre mașină, experiență..."
                    className="resize-none text-sm"
                    rows={3}
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      )}
    </div>
  );
}

function NoteCard({
  note,
  isEditing,
  editContent,
  onEditContentChange,
  onStartEdit,
  onCancelEdit,
  onSave,
  onDelete,
  isSaving,
  isDeleting,
}: {
  note: TestDriveNote;
  isEditing: boolean;
  editContent: string;
  onEditContentChange: (v: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
  onDelete: () => void;
  isSaving: boolean;
  isDeleting: boolean;
}) {
  const { profile } = useAuth();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const createdTs = note.created_at ? new Date(note.created_at).getTime() : 0;
  const updatedTs = note.updated_at ? new Date(note.updated_at).getTime() : 0;
  const wasEdited = updatedTs > createdTs;

  return (
    <div className="rounded-md border bg-background p-3 space-y-2 overflow-hidden">
      {isEditing ? (
        <div className="space-y-2">
          <Textarea
            value={editContent}
            onChange={(e) => onEditContentChange(e.target.value)}
            rows={3}
            className="text-sm"
          />
          <div className="flex gap-2 justify-end">
            <Button type="button" variant="ghost" size="sm" className="h-8" onClick={onCancelEdit}>
              <X className="h-3 w-3 mr-1" /> Anulează
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-8"
              disabled={!editContent.trim() || isSaving}
              onClick={onSave}
            >
              <Check className="h-3 w-3 mr-1" /> {isSaving ? 'Se salvează...' : 'Salvează'}
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-sm whitespace-pre-line break-words">{note.content}</p>
      )}

      <div className="flex items-center justify-between text-xs text-muted-foreground gap-2">
        <span className="min-w-0">
          {note.author?.full_name || 'Necunoscut'} &middot;{' '}
          {safeFormatDate(note.created_at, 'dd MMM yyyy, HH:mm')}
          {wasEdited && ' (editat)'}
        </span>
        {note.created_by === profile?.id && !isEditing && (
          <div className="flex gap-1 shrink-0">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-2"
              onClick={onStartEdit}
            >
              <Pencil className="h-3 w-3 mr-1" /> Editează
            </Button>
            {confirmDelete ? (
              <div className="flex items-center gap-1">
                <span className="text-destructive text-xs">Sigur?</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2"
                  disabled={isDeleting}
                  onClick={() => {
                    setConfirmDelete(false);
                    onDelete();
                  }}
                >
                  Da
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2"
                  onClick={() => setConfirmDelete(false)}
                >
                  Nu
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 className="h-3 w-3 mr-1" /> Șterge
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
