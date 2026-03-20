import { useEffect, useState } from 'react';
import { Loader2, Reply, Forward, MailOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { ScrollArea } from '@/components/ui/scroll-area';
import { EmailMessageItem } from './EmailMessageItem';
import { EmailCompose } from './EmailCompose';
import { useEmailMessages } from '@/hooks/useEmailMessages';
import type { EmailTemplate, EmailThread } from '@/types/email';

interface EmailThreadViewProps {
  thread: EmailThread;
  dealershipId: string;
  accountId: string;
  onMarkAsRead: (threadId: string) => void;
  templates?: EmailTemplate[];
}

export function EmailThreadView({
  thread,
  dealershipId,
  accountId,
  onMarkAsRead,
  templates = [],
}: EmailThreadViewProps) {
  const { messages, messagesLoading, refetch } = useEmailMessages(thread.id);
  const [composeMode, setComposeMode] = useState<'reply' | 'forward' | null>(null);

  // Mark as read on mount
  useEffect(() => {
    if (thread.id && !thread.user_state?.is_read) {
      onMarkAsRead(thread.id);
    }
  }, [thread.id, thread.user_state?.is_read, onMarkAsRead]);

  if (messagesLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const lastMessage = messages[messages.length - 1];

  const replyData = lastMessage
    ? {
        threadId: thread.id,
        subject: thread.subject,
        messageId: lastMessage.message_id,
        references: lastMessage.references_header
          ? `${lastMessage.references_header} ${lastMessage.message_id || ''}`
          : lastMessage.message_id || null,
        toAddress: lastMessage.direction === 'inbound'
          ? lastMessage.from_address
          : lastMessage.to_addresses[0] || '',
      }
    : undefined;

  const forwardData = lastMessage
    ? {
        threadId: '', // New thread for forwarded email
        subject: `Fwd: ${thread.subject.replace(/^Fwd:\s*/i, '')}`,
        messageId: null,
        references: null,
        toAddress: '',
      }
    : undefined;

  return (
    <div className="flex h-full flex-col">
      {/* Thread header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold truncate">{thread.subject}</h2>
          <p className="text-xs text-muted-foreground">
            {thread.message_count} {thread.message_count === 1 ? 'mesaj' : 'mesaje'}
          </p>
        </div>
        <MailOpen className="h-4 w-4 text-muted-foreground shrink-0" />
      </div>

      {/* Messages */}
      <ScrollArea className="flex-1">
        <div className="space-y-3 p-4">
          {messages.map((email, idx) => (
            <EmailMessageItem
              key={email.id}
              email={email}
              dealershipId={dealershipId}
              defaultExpanded={idx === messages.length - 1}
            />
          ))}
        </div>
      </ScrollArea>

      {/* Reply / Forward bar */}
      <Separator />
      <div className="flex items-center gap-2 p-3">
        <Button
          variant="outline"
          size="sm"
          className="rounded-md"
          onClick={() => setComposeMode('reply')}
        >
          <Reply className="h-4 w-4 mr-1.5" />
          Răspunde
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="rounded-md"
          onClick={() => setComposeMode('forward')}
        >
          <Forward className="h-4 w-4 mr-1.5" />
          Redirecționează
        </Button>
      </div>

      {/* Compose dialog */}
      {composeMode && (
        <EmailCompose
          open={!!composeMode}
          onOpenChange={(open) => {
            if (!open) setComposeMode(null);
          }}
          accountId={accountId}
          replyTo={composeMode === 'reply' ? replyData : forwardData}
          onSend={() => {
            setComposeMode(null);
            refetch();
          }}
          templates={templates}
        />
      )}
    </div>
  );
}
