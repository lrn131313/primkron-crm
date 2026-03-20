import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowLeft, Loader2, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useIsMobile } from '@/hooks/use-mobile';
import { useEmailAccounts } from '@/hooks/useEmailAccounts';
import { useEmailThreads } from '@/hooks/useEmailThreads';
import { useEmailTemplates } from '@/hooks/useEmailTemplates';
import { EmailSidebar } from './EmailSidebar';
import { EmailThreadView } from './EmailThreadView';
import { EmailCompose } from './EmailCompose';
import { EmailSetupPrompt } from './EmailSetupPrompt';
import type { EmailFilter } from '@/types/email';

export function EmailInbox() {
  const { dealershipId } = useAuth();
  const isMobile = useIsMobile();
  const [searchParams, setSearchParams] = useSearchParams();

  const { accounts, accountsLoading, myAccount, primaryAccount } = useEmailAccounts(dealershipId || undefined);
  const activeAccount = myAccount || primaryAccount;

  const [filter, setFilter] = useState<EmailFilter>('inbox');
  const { threads, threadsLoading, markAsRead, toggleStar } = useEmailThreads(
    activeAccount?.id,
    filter
  );
  const { templates } = useEmailTemplates(dealershipId || undefined);

  const [composeOpen, setComposeOpen] = useState(false);
  const [mobileShowThread, setMobileShowThread] = useState(false);

  // Active thread from URL
  const activeThreadId = searchParams.get('thread');
  const activeThread = threads.find((t) => t.id === activeThreadId) || null;

  const handleSelectThread = useCallback(
    (threadId: string) => {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('thread', threadId);
        return next;
      });
      if (isMobile) setMobileShowThread(true);
    },
    [setSearchParams, isMobile]
  );

  const handleFilterChange = useCallback((f: EmailFilter) => {
    setFilter(f);
  }, []);

  const handleToggleStar = useCallback(
    (threadId: string, starred: boolean) => {
      toggleStar({ threadId, starred });
    },
    [toggleStar]
  );

  const handleMarkAsRead = useCallback(
    (threadId: string) => {
      markAsRead(threadId);
    },
    [markAsRead]
  );

  // Loading
  if (accountsLoading) {
    return (
      <div className="flex h-[calc(100vh-10rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // No email account — show setup prompt
  if (accounts.length === 0) {
    return <EmailSetupPrompt dealershipId={dealershipId || ''} />;
  }

  // Mobile: thread view
  if (isMobile && mobileShowThread && activeThread && activeAccount) {
    return (
      <div className="flex h-[calc(100vh-10rem)] flex-col">
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label="Înapoi la conversații"
            onClick={() => setMobileShowThread(false)}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h2 className="truncate text-sm font-semibold">
            {activeThread.subject}
          </h2>
        </div>
        <EmailThreadView
          thread={activeThread}
          dealershipId={dealershipId || ''}
          accountId={activeAccount.id}
          onMarkAsRead={handleMarkAsRead}
          templates={templates}
        />
      </div>
    );
  }

  // Mobile: sidebar
  if (isMobile) {
    return (
      <div className="flex h-[calc(100vh-10rem)] flex-col">
        <EmailSidebar
          threads={threads}
          activeThreadId={activeThreadId}
          onSelectThread={handleSelectThread}
          filter={filter}
          onFilterChange={handleFilterChange}
          onCompose={() => setComposeOpen(true)}
          onToggleStar={handleToggleStar}
          accountId={activeAccount?.id}
        />
        {activeAccount && composeOpen && (
          <EmailCompose
            open={composeOpen}
            onOpenChange={setComposeOpen}
            accountId={activeAccount.id}
            templates={templates}
          />
        )}
      </div>
    );
  }

  // Desktop: split view
  return (
    <div className="flex h-[calc(100vh-10rem)] rounded-md border bg-background">
      {/* Left sidebar — 300px */}
      <div className="w-[300px] shrink-0">
        <EmailSidebar
          threads={threads}
          activeThreadId={activeThreadId}
          onSelectThread={handleSelectThread}
          filter={filter}
          onFilterChange={handleFilterChange}
          onCompose={() => setComposeOpen(true)}
          onToggleStar={handleToggleStar}
          accountId={activeAccount?.id}
        />
      </div>

      {/* Right panel — flex-1 */}
      <div className="flex-1">
        {activeThread && activeAccount ? (
          <EmailThreadView
            thread={activeThread}
            dealershipId={dealershipId || ''}
            accountId={activeAccount.id}
            onMarkAsRead={handleMarkAsRead}
            templates={templates}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center text-muted-foreground">
            <Mail className="h-12 w-12 mb-3 opacity-30" />
            <p className="text-sm">Selectează o conversație</p>
          </div>
        )}
      </div>

      {/* Compose dialog — conditional mount to force remount and reset state */}
      {activeAccount && composeOpen && (
        <EmailCompose
          open={composeOpen}
          onOpenChange={setComposeOpen}
          accountId={activeAccount.id}
          templates={templates}
        />
      )}
    </div>
  );
}
