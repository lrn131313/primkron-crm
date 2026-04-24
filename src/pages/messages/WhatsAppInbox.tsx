import { Loader2, MessageSquareWarning } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import '@/components/whatsapp/whatsapp-theme.css';
import { ConversationList } from '@/components/whatsapp/ConversationList';
import { PhoneNumberSwitcher } from '@/components/whatsapp/PhoneNumberSwitcher';
import { WhatsAppChatPanel } from '@/components/whatsapp/WhatsAppChatPanel';
import { useWhatsAppPhoneNumbers } from '@/hooks/whatsapp';
import { useWhatsAppConversations } from '@/hooks/whatsapp/useWhatsAppConversations';
import { formatForDisplay } from '@/lib/whatsapp/phone';
import { evaluateServiceWindow } from '@/lib/whatsapp/serviceWindow';

export const WhatsAppInbox = () => {
  const { data: numbers = [], isLoading: numbersLoading } = useWhatsAppPhoneNumbers();

  const [activePhoneNumberId, setActivePhoneNumberId] = useState<string | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);

  useEffect(() => {
    if (!activePhoneNumberId && numbers.length > 0) {
      setActivePhoneNumberId(numbers[0].id);
    }
  }, [numbers, activePhoneNumberId]);

  const { data: conversations = [] } = useWhatsAppConversations(activePhoneNumberId);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConversationId) ?? null,
    [conversations, activeConversationId]
  );

  const activeAccountId = useMemo(
    () => numbers.find((n) => n.id === activePhoneNumberId)?.account_id ?? null,
    [numbers, activePhoneNumberId]
  );

  // When phone changes or first load, auto-select first conversation
  useEffect(() => {
    if (!activeConversationId && conversations.length > 0) {
      setActiveConversationId(conversations[0].id);
    }
  }, [conversations, activeConversationId]);

  if (numbersLoading) {
    return (
      <div className="flex h-[calc(100vh-8rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (numbers.length === 0) {
    return (
      <div className="flex h-[calc(100vh-8rem)] flex-col items-center justify-center gap-3 rounded-md border bg-background p-8 text-center">
        <MessageSquareWarning className="h-10 w-10 text-muted-foreground/60" />
        <h3 className="text-lg font-semibold">Niciun număr WhatsApp conectat</h3>
        <p className="max-w-sm text-sm text-muted-foreground">
          Admin-ul dealership-ului poate conecta unul sau mai multe numere din{' '}
          <span className="font-medium">Setări → WhatsApp</span>.
        </p>
      </div>
    );
  }

  const windowState = evaluateServiceWindow(activeConversation?.window_expires_at);
  const title =
    activeConversation?.customer_display_name ??
    (activeConversation ? formatForDisplay(activeConversation.customer_phone_e164) : '');
  const phoneDisplay = activeConversation
    ? formatForDisplay(activeConversation.customer_phone_e164)
    : '';

  return (
    <div className="wa-app flex h-[calc(100vh-8rem)] flex-col">
      {numbers.length > 1 && (
        <div
          className="flex items-center gap-2 px-3 py-2"
          style={{ background: 'var(--wa-panel-header-bg)' }}
        >
          <PhoneNumberSwitcher
            numbers={numbers}
            value={activePhoneNumberId}
            onChange={(id) => {
              setActivePhoneNumberId(id);
              setActiveConversationId(null);
            }}
          />
        </div>
      )}
      <div
        className="flex flex-1 overflow-hidden"
        style={{
          background: 'var(--wa-panel-bg)',
          boxShadow: 'var(--wa-shadow-panel)',
        }}
      >
        <div className="w-[410px] shrink-0" style={{ borderRight: '1px solid var(--wa-divider)' }}>
          <ConversationList
            phoneNumberId={activePhoneNumberId}
            activeConversationId={activeConversationId}
            onSelect={setActiveConversationId}
          />
        </div>
        <WhatsAppChatPanel
          conversationId={activeConversationId}
          accountId={activeAccountId}
          title={title}
          phoneDisplay={phoneDisplay}
          customerId={activeConversation?.customer_id ?? null}
          windowExpiresAt={activeConversation?.window_expires_at ?? null}
          windowOpen={windowState.open}
        />
      </div>
    </div>
  );
};
