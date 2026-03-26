import { format } from 'date-fns';
import { ro } from 'date-fns/locale';
import { StickyNote } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';

interface CustomerQuickNoteProps {
  customerId: string;
  recentNotes: Array<{
    id: string;
    content: string;
    created_at: string;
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
  const showSectionTitle = previewNotes.length > 0 || expanded;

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

  const handleCancel = () => {
    setContent('');
    setExpanded(false);
  };

  const formatAuthor = (
    profiles: { first_name: string | null; last_name: string | null } | null | undefined,
  ) => {
    if (!profiles) return '';
    const parts = [profiles.first_name, profiles.last_name].filter(Boolean);
    return parts.length > 0 ? parts.join(' ') : '';
  };

  return (
    <div>
      {showSectionTitle && (
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground mb-3">
          Note Rapide
        </p>
      )}

      {!expanded && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="flex items-center gap-2 border border-dashed border-border/60 rounded-md px-3 py-2 w-full text-left hover:text-foreground transition-colors"
        >
          <StickyNote className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
          <span className="text-sm text-muted-foreground">Adaugă notă rapidă...</span>
        </button>
      )}

      {expanded && (
        <div className="space-y-2">
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Scrie o notă..."
            className="text-sm min-h-[72px] resize-none rounded-md border"
            rows={3}
            autoFocus
          />
          <div className="flex items-center gap-2">
            <Button size="sm" className="h-8 text-sm" onClick={handleSave} disabled={isSaving || !content.trim()}>
              {isSaving ? 'Se salvează...' : 'Salvează'}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 text-sm"
              onClick={handleCancel}
            >
              Anulează
            </Button>
          </div>
        </div>
      )}

      {previewNotes.length > 0 && (
        <div className="mt-3 space-y-0">
          {previewNotes.map((note, index) => {
            const author = formatAuthor(note.profiles);
            const date = format(new Date(note.created_at), 'd MMM yyyy', { locale: ro });
            const truncatedContent =
              note.content.length > 80 ? `${note.content.slice(0, 80)}…` : note.content;

            return (
              <div key={note.id}>
                {index > 0 && <div className="border-t border-border/40 my-2" />}
                <div>
                  <p className="text-[12px] text-muted-foreground mb-0.5">
                    {date}
                    {author && ` · ${author}`}
                  </p>
                  <p className="text-sm">{truncatedContent}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
