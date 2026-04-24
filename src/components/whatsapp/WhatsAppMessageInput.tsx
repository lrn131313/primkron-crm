import { Loader2, Send } from 'lucide-react';
import { type KeyboardEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useWhatsAppMessageMutations } from '@/hooks/whatsapp';
import { cn } from '@/lib/utils';
import { TemplatePicker } from './TemplatePicker';

interface WhatsAppMessageInputProps {
  conversationId: string;
  accountId: string | null;
  windowOpen: boolean;
}

export const WhatsAppMessageInput = ({
  conversationId,
  accountId,
  windowOpen,
}: WhatsAppMessageInputProps) => {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { sendText, sendTemplate } = useWhatsAppMessageMutations();

  const handleSendText = async () => {
    const trimmed = text.trim();
    if (!trimmed || sendText.isPending) return;
    await sendText.mutateAsync({ conversationId, body: trimmed });
    setText('');
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSendText();
    }
  };

  const handleSendTemplate = async ({
    templateName,
    templateLanguage,
    renderedBody,
  }: {
    templateName: string;
    templateLanguage: string;
    renderedBody: string;
  }) => {
    await sendTemplate.mutateAsync({
      conversationId,
      templateName,
      templateLanguage,
      renderedBody,
    });
  };

  return (
    <div className="border-t bg-background px-3 py-2">
      {!windowOpen && (
        <div className="mb-2 rounded-md bg-muted px-3 py-1.5 text-xs text-muted-foreground">
          Fereastra de 24h a expirat. Trimite un template pentru a relua conversația.
        </div>
      )}
      <div className="flex items-end gap-2">
        <TemplatePicker
          accountId={accountId}
          onSend={handleSendTemplate}
          disabled={sendTemplate.isPending}
        />
        <Textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={windowOpen ? 'Scrie un mesaj...' : 'Trimite un template'}
          disabled={!windowOpen || sendText.isPending}
          rows={1}
          className={cn('min-h-[36px] resize-none', 'max-h-32 overflow-y-auto')}
        />
        <Button
          type="button"
          size="icon"
          onClick={handleSendText}
          disabled={!windowOpen || !text.trim() || sendText.isPending}
          className="h-9 w-9 shrink-0 bg-emerald-500 hover:bg-emerald-600"
          aria-label="Trimite"
        >
          {sendText.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </Button>
      </div>
    </div>
  );
};
