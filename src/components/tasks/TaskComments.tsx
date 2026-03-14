import { useState, useRef, useEffect } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { ro } from 'date-fns/locale';
import { Send, Trash2, MessageSquare } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { useTaskComments } from '@/hooks/useTaskComments';

interface TaskCommentsProps {
  taskId: string;
}

export function TaskComments({ taskId }: TaskCommentsProps) {
  const { profile } = useAuth();
  const { comments, isLoading, addComment, deleteComment } = useTaskComments(taskId);
  const [content, setContent] = useState('');
  const listEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [comments.length]);

  const handleSubmit = () => {
    const trimmed = content.trim();
    if (!trimmed) return;
    addComment.mutate(trimmed);
    setContent('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const getInitials = (name: string | undefined | null) => {
    if (!name) return '?';
    return name
      .split(' ')
      .map((w) => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  if (isLoading) {
    return (
      <div className="space-y-4 p-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="h-8 w-8 rounded-full shrink-0" />
            <div className="space-y-2 flex-1">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-full" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Comments list */}
      <div className="space-y-4 max-h-[360px] overflow-y-auto pr-1">
        {comments.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-muted-foreground">
            <MessageSquare className="h-8 w-8 mb-2 opacity-50" />
            <p className="text-sm">Niciun comentariu încă.</p>
          </div>
        ) : (
          comments.map((comment) => (
            <div
              key={comment.id}
              className={cn(
                'group flex gap-3 rounded-md p-2 transition-colors',
                'hover:bg-muted/50'
              )}
            >
              <Avatar className="h-8 w-8 shrink-0">
                <AvatarImage src={comment.author?.avatar_url ?? undefined} />
                <AvatarFallback className="text-xs">
                  {getInitials(comment.author?.full_name)}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium truncate">
                    {comment.author?.full_name ?? 'Utilizator necunoscut'}
                  </span>
                  <span className="text-xs text-muted-foreground shrink-0">
                    {formatDistanceToNow(new Date(comment.created_at), {
                      addSuffix: true,
                      locale: ro,
                    })}
                  </span>
                  {comment.author_id === profile?.id && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn(
                        'h-6 w-6 ml-auto opacity-0 group-hover:opacity-100 transition-opacity',
                        'text-muted-foreground hover:text-destructive'
                      )}
                      onClick={() => deleteComment.mutate(comment.id)}
                      disabled={deleteComment.isPending}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
                <p className="text-sm text-foreground whitespace-pre-wrap break-words mt-0.5">
                  {comment.content}
                </p>
              </div>
            </div>
          ))
        )}
        <div ref={listEndRef} />
      </div>

      {/* Add comment form */}
      <div className="flex gap-2 items-end border-t pt-3 dark:border-border">
        <Textarea
          placeholder="Scrie un comentariu..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={2}
          className="resize-none rounded-md text-sm min-h-[60px]"
        />
        <Button
          size="icon"
          className="shrink-0 rounded-md h-10 w-10"
          onClick={handleSubmit}
          disabled={!content.trim() || addComment.isPending}
        >
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
