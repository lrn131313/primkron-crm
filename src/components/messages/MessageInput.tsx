import { Paperclip, Send, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { TeamMemberContact } from '@/hooks/useChannels';
import { supabase } from '@/integrations/supabase/client';
import { MentionAutocomplete } from './MentionAutocomplete';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

const MAX_FILE_SIZE = 10485760; // 10MB

interface MessageInputProps {
  channelId: string;
  members: TeamMemberContact[];
  onSend: (params: {
    content: string;
    replyToId?: string;
    attachmentUrl?: string;
    attachmentType?: string;
    attachmentName?: string;
    attachmentSizeBytes?: number;
    mentionUserIds?: string[];
  }) => Promise<unknown>;
  isSending: boolean;
  replyTo?: { id: string; content: string; senderName?: string } | null;
  onCancelReply: () => void;
  onTyping: () => void;
  disabled?: boolean;
  dealershipId: string;
}

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
};

export const MessageInput = ({
  channelId,
  members,
  onSend,
  isSending,
  replyTo,
  onCancelReply,
  onTyping,
  disabled,
  dealershipId,
}: MessageInputProps) => {
  const [text, setText] = useState('');
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  // @mention state
  const [mentionFilter, setMentionFilter] = useState('');
  const [mentionVisible, setMentionVisible] = useState(false);
  const [mentionAt, setMentionAt] = useState<number | null>(null);
  const [mentionIds, setMentionIds] = useState<Set<string>>(new Set());

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastTypingRef = useRef<number>(0);

  // Focus textarea when reply is set
  useEffect(() => {
    if (replyTo) {
      textareaRef.current?.focus();
    }
  }, [replyTo]);

  // Auto-resize textarea
  const resizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const lineHeight = 20;
    const maxHeight = lineHeight * 6 + 16; // 6 rows + padding
    el.style.height = `${Math.min(el.scrollHeight, maxHeight)}px`;
  }, []);

  useEffect(() => {
    resizeTextarea();
  }, [text, resizeTextarea]);

  const uploadAttachment = async (
    file: File
  ): Promise<{ url: string; type: string; name: string; size: number }> => {
    const ext = file.name.split('.').pop();
    const fileName = `${crypto.randomUUID()}.${ext}`;
    const path = `${dealershipId}/${channelId}/${fileName}`;

    const { error } = await supabase.storage.from('team-attachments').upload(path, file);
    if (error) throw error;

    const attachmentType = file.type.startsWith('image/')
      ? 'image'
      : file.type === 'application/pdf'
        ? 'pdf'
        : 'document';

    return { url: path, type: attachmentType, name: file.name, size: file.size };
  };

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed && !pendingFile) return;
    if (isSending || isUploading) return;

    let uploadedPath: string | null = null;
    let attachmentUrl: string | undefined;
    let attachmentType: string | undefined;
    let attachmentName: string | undefined;
    let attachmentSizeBytes: number | undefined;

    setIsUploading(true);

    // Upload first — separate from send so a send failure can clean up the
    // file. Without this split, a successful upload + failed send leaves an
    // orphaned object in the team-attachments bucket.
    if (pendingFile) {
      try {
        const result = await uploadAttachment(pendingFile);
        uploadedPath = result.url;
        attachmentUrl = result.url;
        attachmentType = result.type;
        attachmentName = result.name;
        attachmentSizeBytes = result.size;
      } catch (err) {
        setIsUploading(false);
        toast.error('Eroare la încărcarea fișierului');
        return;
      }
    }

    try {
      await onSend({
        content: trimmed,
        replyToId: replyTo?.id,
        attachmentUrl,
        attachmentType,
        attachmentName,
        attachmentSizeBytes,
        mentionUserIds: mentionIds.size > 0 ? Array.from(mentionIds) : undefined,
      });

      setText('');
      setPendingFile(null);
      setMentionIds(new Set());
      onCancelReply();

      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    } catch (err) {
      // Send failed AFTER upload succeeded — remove the orphan from storage.
      if (uploadedPath) {
        try {
          await supabase.storage.from('team-attachments').remove([uploadedPath]);
        } catch {
          // Best-effort cleanup; if removal fails the file lingers but we
          // surface the original send error to the user, not a cleanup error.
        }
      }
      toast.error('Eroare la trimiterea mesajului');
    } finally {
      setIsUploading(false);
      // Focus after all state updates + re-render
      requestAnimationFrame(() => {
        textareaRef.current?.focus();
      });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionVisible) {
      // Let arrow keys / escape / enter be handled by autocomplete via keyboard — close on Escape
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionVisible(false);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setText(value);

    // Typing throttle — max once per 2s
    const now = Date.now();
    if (now - lastTypingRef.current > 2000) {
      lastTypingRef.current = now;
      onTyping();
    }

    // @mention detection
    const cursor = e.target.selectionStart ?? value.length;
    const textUpToCursor = value.slice(0, cursor);
    const atIndex = textUpToCursor.lastIndexOf('@');

    if (atIndex !== -1) {
      const textAfterAt = textUpToCursor.slice(atIndex + 1);
      // Only trigger if no space in the mention fragment
      if (!textAfterAt.includes(' ') && !textAfterAt.includes('\n')) {
        setMentionAt(atIndex);
        setMentionFilter(textAfterAt);
        setMentionVisible(true);
        return;
      }
    }

    setMentionVisible(false);
    setMentionAt(null);
  };

  const handleMentionSelect = (member: TeamMemberContact) => {
    if (mentionAt === null) return;

    // Replace @filter with @FullName + space
    const before = text.slice(0, mentionAt);
    const cursor = textareaRef.current?.selectionStart ?? text.length;
    const after = text.slice(cursor);
    const newText = `${before}@${member.full_name} ${after}`;
    setText(newText);

    setMentionIds((prev) => new Set(prev).add(member.id));
    setMentionVisible(false);
    setMentionAt(null);
    setMentionFilter('');

    // Restore focus + move cursor after inserted mention
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        const pos = before.length + member.full_name.length + 2; // @name + space
        textareaRef.current.setSelectionRange(pos, pos);
      }
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset input so same file can be re-selected
    e.target.value = '';

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      toast.error('Tip de fișier nepermis');
      return;
    }

    if (file.size > MAX_FILE_SIZE) {
      toast.error('Fișierul depășește limita de 10 MB');
      return;
    }

    setPendingFile(file);
  };

  const isBusy = isSending || isUploading;
  const canSend = (text.trim().length > 0 || !!pendingFile) && !isBusy && !disabled;

  return (
    <div className="border-t border-border px-4 py-3 bg-background">
      {/* Reply preview */}
      {replyTo && (
        <div className="mb-1.5 ml-10 inline-flex items-center gap-1 rounded-md bg-muted/60 border-l-2 border-primary/40 pl-2 pr-1 py-1 text-sm">
          <span className="truncate text-muted-foreground max-w-[400px]">
            <span className="font-medium text-foreground">{replyTo.senderName ?? 'mesaj'}</span>
            {' · '}
            {replyTo.content}
          </span>
          <Button variant="ghost" size="icon" className="h-5 w-5 shrink-0" onClick={onCancelReply}>
            <X className="h-3 w-3" />
          </Button>
        </div>
      )}

      {/* Attachment preview */}
      {pendingFile && (
        <div className="mb-2 flex items-center gap-2 rounded-md bg-muted px-3 py-1.5 text-sm">
          <span className="flex-1 truncate text-foreground">{pendingFile.name}</span>
          <span className="shrink-0 text-muted-foreground">{formatFileSize(pendingFile.size)}</span>
          <Button
            variant="ghost"
            size="icon"
            className="h-5 w-5 shrink-0"
            onClick={() => setPendingFile(null)}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      {/* Input row */}
      <div className="relative flex items-end gap-2">
        {/* @mention dropdown */}
        {mentionVisible && (
          <MentionAutocomplete
            members={members}
            filter={mentionFilter}
            onSelect={handleMentionSelect}
            onClose={() => setMentionVisible(false)}
            visible={mentionVisible}
          />
        )}

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8 shrink-0"
          onClick={() => fileInputRef.current?.click()}
          disabled={isBusy || disabled}
          title="Atașează fișier"
        >
          <Paperclip className="h-4 w-4" />
        </Button>

        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          accept={Array.from(ALLOWED_MIME_TYPES).join(',')}
          onChange={handleFileChange}
        />

        <Textarea
          ref={textareaRef}
          value={text}
          onChange={handleTextChange}
          onKeyDown={handleKeyDown}
          placeholder="Scrie un mesaj..."
          disabled={disabled}
          rows={1}
          className="min-h-[32px] h-8 flex-1 resize-none overflow-hidden py-1.5 text-sm leading-5"
        />

        <Button
          type="button"
          size="icon"
          className="h-8 w-8 shrink-0"
          onClick={handleSend}
          disabled={!canSend}
          title="Trimite"
        >
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
};
