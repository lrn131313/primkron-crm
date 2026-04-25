import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { TestDriveNote } from '@/features/test-drives/hooks/useTestDriveNotes';

const safeFormat = (dateStr: string | null | undefined, fmt: string): string => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '—';
  return format(d, fmt, { locale: ro });
};

export interface TestDriveNoteCardProps {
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
  currentUserId?: string;
}

export function TestDriveNoteCard({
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
  currentUserId,
}: TestDriveNoteCardProps) {
  const createdTs = note.created_at ? new Date(note.created_at).getTime() : 0;
  const updatedTs = note.updated_at ? new Date(note.updated_at).getTime() : 0;
  const wasEdited = updatedTs > createdTs;

  return (
    <div className="group py-3 border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md px-3 bg-muted/30 overflow-hidden">
      {isEditing ? (
        <div className="space-y-5">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1">
            <span className="font-medium text-foreground">
              {note.author?.full_name || 'Necunoscut'}
            </span>
            <span>&middot;</span>
            <span>{safeFormat(note.created_at, 'dd MMM yyyy, HH:mm')}</span>
          </div>
          <Textarea
            value={editContent}
            onChange={(e) => onEditContentChange(e.target.value)}
            rows={3}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Escape') onCancelEdit();
            }}
          />
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" size="sm" className="h-8" onClick={onCancelEdit}>
              Anulează
            </Button>
            <Button
              size="sm"
              className="h-8"
              disabled={!editContent.trim() || isSaving}
              onClick={onSave}
            >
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
              <span>&middot;</span>
              <span>{safeFormat(note.created_at, 'dd MMM yyyy, HH:mm')}</span>
              {wasEdited && <span className="italic">(editat)</span>}
            </div>
            {note.created_by === currentUserId && (
              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onStartEdit}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-destructive hover:text-destructive"
                  onClick={onDelete}
                  disabled={isDeleting}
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
}
