import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { formatRelativeDate } from '@/lib/utils';

interface CustomerQuickNoteProps {
  customerId: string;
  recentNotes: Array<{
    id: string;
    content: string;
    created_at: string;
    author?: { full_name: string } | null;
    profiles?: { first_name: string | null; last_name: string | null } | null;
  }>;
  onNoteAdded?: () => void;
}

export const CustomerQuickNote = ({
  customerId,
  recentNotes,
  onNoteAdded,
}: CustomerQuickNoteProps) => {
  const [expanded, setExpanded] = useState(false);
  const [content, setContent] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const { profile } = useAuth();
  const queryClient = useQueryClient();

  const previewNotes = recentNotes.slice(0, 2);

  const handleSave = async () => {
    const trimmed = content.trim();
    if (!trimmed || !profile?.id || !profile?.dealership_id) return;

    setIsSaving(true);
    try {
      const { error } = await supabase.from('customer_notes').insert({
        customer_id: customerId,
        content: trimmed,
        created_by: profile.id,
        dealership_id: profile.dealership_id,
      });

      if (error) throw error;

      await queryClient.invalidateQueries({ queryKey: ['customer-notes', customerId] });
      onNoteAdded?.();
      toast.success('Notă adăugată');
      setContent('');
      setExpanded(false);
    } catch {
      toast.error('Eroare la salvare');
    } finally {
      setIsSaving(false);
    }
  };

  const formatAuthor = (note: (typeof previewNotes)[number]) => {
    if (note.author?.full_name) return note.author.full_name;
    if (note.profiles) {
      const parts = [note.profiles.first_name, note.profiles.last_name].filter(Boolean);
      if (parts.length > 0) return parts.join(' ');
    }
    return 'Necunoscut';
  };

  return (
    <div className="space-y-4">
      {/* Compact input */}
      {expanded ? (
        <div className="space-y-5">
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Scrie o notă..."
            rows={3}
            maxLength={2000}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                handleSave();
              }
              if (e.key === 'Escape') {
                setContent('');
                setExpanded(false);
              }
            }}
          />
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">{content.length}/2000</span>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="xs"
                onClick={() => {
                  setContent('');
                  setExpanded(false);
                }}
              >
                Anulează
              </Button>
              <Button size="xs" onClick={handleSave} disabled={isSaving || !content.trim()}>
                {isSaving ? 'Se salvează...' : 'Adaugă'}
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="w-full flex items-center gap-3 rounded-md border border-border/60 bg-background px-3 h-10 text-sm text-muted-foreground hover:border-border hover:bg-muted/30 transition-colors text-left"
        >
          Scrie o notă...
        </button>
      )}

      {/* Recent notes preview */}
      {previewNotes.length > 0 && (
        <div className="space-y-3">
          {previewNotes.map((note) => {
            const author = formatAuthor(note);
            const truncatedContent =
              note.content.length > 80 ? `${note.content.slice(0, 80)}…` : note.content;

            return (
              <div
                key={note.id}
                className="py-3 px-3 bg-background rounded-md border border-border/60"
              >
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{author}</span>
                  <span>·</span>
                  <span>{formatRelativeDate(note.created_at)}</span>
                </div>
                <p className="text-sm mt-1 whitespace-pre-line break-words">{truncatedContent}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
