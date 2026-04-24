import { Loader2, Mic, Paperclip, Send, Smile } from 'lucide-react';
import { type KeyboardEvent, useRef, useState } from 'react';
import { useWhatsAppMessageMutations } from '@/hooks/whatsapp';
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

  const canSendText = windowOpen && text.trim().length > 0 && !sendText.isPending;

  const handleSendText = async () => {
    if (!canSendText) return;
    const trimmed = text.trim();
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
    <div className="wa-input-dock">
      <button type="button" className="wa-icon-btn" aria-label="Emoji">
        <Smile size={24} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        className="wa-icon-btn"
        aria-label="Atașează"
        title="Atașamente — disponibil în versiunea următoare"
      >
        <Paperclip size={22} strokeWidth={1.75} />
      </button>

      <div className="wa-input-pill">
        <textarea
          ref={textareaRef}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            windowOpen ? 'Scrie un mesaj' : 'Fereastra de 24h a expirat — trimite un template'
          }
          disabled={!windowOpen || sendText.isPending}
          rows={1}
        />
      </div>

      {canSendText ? (
        <button
          type="button"
          onClick={handleSendText}
          className="wa-icon-btn wa-send-btn"
          aria-label="Trimite"
        >
          {sendText.isPending ? (
            <Loader2 size={22} className="animate-spin" />
          ) : (
            <Send size={22} strokeWidth={2} />
          )}
        </button>
      ) : (
        <div className="flex items-center">
          <TemplatePicker
            accountId={accountId}
            onSend={handleSendTemplate}
            disabled={sendTemplate.isPending}
            triggerVariant="outline"
          />
          <button
            type="button"
            className="wa-icon-btn"
            aria-label="Voce"
            title="Mesaj vocal — disponibil în versiunea următoare"
          >
            <Mic size={22} strokeWidth={1.75} />
          </button>
        </div>
      )}
    </div>
  );
};
