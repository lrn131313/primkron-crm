import { useState } from 'react';
import { ArrowDown, ArrowUp, FileText, Pencil, Plus, Trash2 } from 'lucide-react';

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
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useContractClauses, type ContractClause } from '@/hooks/useContractClauses';
import { useAuth } from '@/hooks/useAuth';
import { formatRelativeDate } from '@/lib/utils';

interface ContractClausesTabProps {
  contractId: string;
  enabled: boolean;
}

export const ContractClausesTab = ({ contractId, enabled }: ContractClausesTabProps) => {
  const { profile } = useAuth();
  const { clauses, totalCount, isLoading, addClause, updateClause, deleteClause, reorderClauses } =
    useContractClauses(contractId, { enabled });

  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [editingBody, setEditingBody] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleAdd = () => {
    if (!newTitle.trim() || addClause.isPending) return;
    addClause.mutate(
      { title: newTitle.trim(), body: newBody.trim() },
      {
        onSuccess: () => {
          setNewTitle('');
          setNewBody('');
          setShowAddForm(false);
        },
      }
    );
  };

  const handleMove = (index: number, direction: 'up' | 'down') => {
    const swapIndex = direction === 'up' ? index - 1 : index + 1;
    if (swapIndex < 0 || swapIndex >= clauses.length) return;
    const ordered = [...clauses];
    [ordered[index], ordered[swapIndex]] = [ordered[swapIndex], ordered[index]];
    reorderClauses.mutate(ordered.map((c) => c.id));
  };

  return (
    <div className="rounded-xl border border-border bg-gradient-to-b from-muted/30 to-transparent p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold flex items-center gap-2">
          <FileText className="h-4 w-4 text-primary" />
          Clauze suplimentare
        </h3>
        <Button
          variant="outline"
          size="sm"
          className="h-8 text-sm"
          onClick={() => setShowAddForm(true)}
        >
          <Plus className="h-3.5 w-3.5 mr-1" />
          Adaugă clauză
        </Button>
      </div>

      <div className="space-y-4">
        {showAddForm && (
          <div className="space-y-3 p-3 rounded-md border border-border/60 bg-background">
            <Input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Titlul clauzei"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setNewTitle('');
                  setNewBody('');
                  setShowAddForm(false);
                }
              }}
            />
            <Textarea
              value={newBody}
              onChange={(e) => setNewBody(e.target.value)}
              placeholder="Textul clauzei..."
              rows={3}
              maxLength={5000}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  handleAdd();
                }
                if (e.key === 'Escape') {
                  setNewTitle('');
                  setNewBody('');
                  setShowAddForm(false);
                }
              }}
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{newBody.length}/5000</span>
              <div className="flex gap-2">
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setNewTitle('');
                    setNewBody('');
                    setShowAddForm(false);
                  }}
                >
                  Anulează
                </Button>
                <Button
                  size="xs"
                  disabled={!newTitle.trim() || addClause.isPending}
                  onClick={handleAdd}
                >
                  {addClause.isPending ? 'Se adaugă...' : 'Adaugă'}
                </Button>
              </div>
            </div>
          </div>
        )}

        {!showAddForm && <Separator />}

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : totalCount === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <FileText className="h-12 w-12 text-muted-foreground/40 mb-3" />
            <p className="text-sm text-muted-foreground">
              Nu există clauze suplimentare pentru acest contract.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {clauses.map((clause, index) => (
              <ClauseCard
                key={clause.id}
                clause={clause}
                index={index}
                total={clauses.length}
                isOwner={clause.created_by === profile?.id}
                isEditing={editingId === clause.id}
                editingTitle={editingTitle}
                editingBody={editingBody}
                onEditingTitleChange={setEditingTitle}
                onEditingBodyChange={setEditingBody}
                onStartEdit={() => {
                  setEditingId(clause.id);
                  setEditingTitle(clause.title);
                  setEditingBody(clause.body);
                }}
                onCancelEdit={() => setEditingId(null)}
                onSaveEdit={() => {
                  updateClause.mutate(
                    { id: clause.id, title: editingTitle.trim(), body: editingBody.trim() },
                    { onSuccess: () => setEditingId(null) }
                  );
                }}
                isSaving={updateClause.isPending}
                onDelete={() => setDeletingId(clause.id)}
                onMoveUp={() => handleMove(index, 'up')}
                onMoveDown={() => handleMove(index, 'down')}
              />
            ))}
          </div>
        )}
      </div>

      <AlertDialog open={!!deletingId} onOpenChange={(open) => !open && setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Ștergi clauza?</AlertDialogTitle>
            <AlertDialogDescription>Această acțiune nu poate fi anulată.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Anulează</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                if (deletingId) {
                  deleteClause.mutate(deletingId, { onSuccess: () => setDeletingId(null) });
                }
              }}
            >
              {deleteClause.isPending ? 'Se șterge...' : 'Șterge'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

const ClauseCard = ({
  clause,
  index,
  total,
  isOwner,
  isEditing,
  editingTitle,
  editingBody,
  onEditingTitleChange,
  onEditingBodyChange,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  isSaving,
  onDelete,
  onMoveUp,
  onMoveDown,
}: {
  clause: ContractClause;
  index: number;
  total: number;
  isOwner: boolean;
  isEditing: boolean;
  editingTitle: string;
  editingBody: string;
  onEditingTitleChange: (val: string) => void;
  onEditingBodyChange: (val: string) => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: () => void;
  isSaving: boolean;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
}) => (
  <div className="group py-3 border border-border/60 hover:border-border hover:shadow-sm transition-all rounded-md px-3 bg-background">
    {isEditing ? (
      <div className="space-y-3">
        <Input
          value={editingTitle}
          onChange={(e) => onEditingTitleChange(e.target.value)}
          placeholder="Titlul clauzei"
          autoFocus
          onKeyDown={(e) => {
            if (e.key === 'Escape') onCancelEdit();
          }}
        />
        <Textarea
          value={editingBody}
          onChange={(e) => onEditingBodyChange(e.target.value)}
          rows={3}
          maxLength={5000}
          placeholder="Textul clauzei..."
          onKeyDown={(e) => {
            if (e.key === 'Escape') onCancelEdit();
          }}
        />
        <div className="flex gap-2 justify-end">
          <Button variant="ghost" size="xs" onClick={onCancelEdit}>
            Anulează
          </Button>
          <Button size="xs" disabled={!editingTitle.trim() || isSaving} onClick={onSaveEdit}>
            {isSaving ? 'Se salvează...' : 'Salvează'}
          </Button>
        </div>
      </div>
    ) : (
      <>
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-medium text-muted-foreground">{index + 1}.</span>
              <h4 className="text-sm font-semibold truncate">{clause.title}</h4>
            </div>
            {clause.body && (
              <p className="text-sm text-muted-foreground whitespace-pre-wrap mt-1">
                {clause.body}
              </p>
            )}
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground mt-2">
              <span>{clause.author?.full_name || 'Necunoscut'}</span>
              <span>·</span>
              <span>{formatRelativeDate(clause.created_at)}</span>
              {clause.updated_at !== clause.created_at && <span className="italic">(editat)</span>}
            </div>
          </div>
          <div className="flex items-center gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
            {total > 1 && (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={onMoveUp}
                  disabled={index === 0}
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={onMoveDown}
                  disabled={index === total - 1}
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </Button>
              </>
            )}
            {isOwner && (
              <>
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
              </>
            )}
          </div>
        </div>
      </>
    )}
  </div>
);
