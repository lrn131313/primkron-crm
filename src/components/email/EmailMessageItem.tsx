import { useState } from 'react';
import { format } from 'date-fns';
import { ro } from 'date-fns/locale/ro';
import { ChevronDown, ChevronUp } from 'lucide-react';
import DOMPurify from 'dompurify';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmailAttachmentList } from './EmailAttachmentList';
import type { Email, EmailStatus } from '@/types/email';

interface EmailMessageItemProps {
  email: Email;
  dealershipId: string;
  defaultExpanded?: boolean;
}

const STATUS_LABELS: Record<EmailStatus, string> = {
  draft: 'Ciornă',
  sending: 'Se trimite...',
  sent: 'Trimis',
  delivered: 'Livrat',
  bounced: 'Respins',
  failed: 'Eșuat',
  received: 'Primit',
};

const STATUS_VARIANTS: Record<EmailStatus, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  draft: 'outline',
  sending: 'secondary',
  sent: 'secondary',
  delivered: 'default',
  bounced: 'destructive',
  failed: 'destructive',
  received: 'default',
};

function sanitizeEmailHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      'p', 'br', 'b', 'i', 'u', 'strong', 'em', 'a', 'ul', 'ol', 'li',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'code',
      'table', 'thead', 'tbody', 'tr', 'th', 'td', 'img', 'span', 'div',
      'hr',
    ],
    ALLOWED_ATTR: ['href', 'src', 'alt', 'style', 'class', 'target', 'width', 'height'],
    ALLOW_DATA_ATTR: false,
  });
}

export function EmailMessageItem({ email, dealershipId, defaultExpanded = false }: EmailMessageItemProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const timestamp = email.sent_at || email.received_at || email.created_at;
  const formattedDate = timestamp
    ? format(new Date(timestamp), 'dd MMM yyyy, HH:mm', { locale: ro })
    : '';

  const sanitizedBody = email.body_html ? sanitizeEmailHtml(email.body_html) : null;
  const iframeContent = sanitizedBody
    ? `<!DOCTYPE html><html><head><meta charset="utf-8"><base target="_blank"><style>body{margin:0;padding:8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:14px;line-height:1.5;color:#333;word-wrap:break-word;}a{color:#2563eb;}img{max-width:100%;height:auto;}</style></head><body>${sanitizedBody}</body></html>`
    : null;

  return (
    <div className="border rounded-md bg-card">
      {/* Header — always visible */}
      <button
        type="button"
        className="w-full flex items-start justify-between gap-3 p-3 text-left hover:bg-muted/30 transition-colors rounded-md"
        onClick={() => setExpanded((v) => !v)}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-sm truncate">
              {email.from_name || email.from_address}
            </span>
            {email.direction === 'outbound' && (
              <Badge variant={STATUS_VARIANTS[email.status]} className="text-xs shrink-0">
                {STATUS_LABELS[email.status]}
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground truncate">
            {email.from_address}
            {email.to_addresses.length > 0 && (
              <> &rarr; {email.to_addresses.join(', ')}</>
            )}
          </p>
          {email.cc_addresses && email.cc_addresses.length > 0 && (
            <p className="text-xs text-muted-foreground">
              CC: {email.cc_addresses.join(', ')}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-muted-foreground whitespace-nowrap">{formattedDate}</span>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
      </button>

      {/* Body — collapsible */}
      {expanded && (
        <div className="border-t px-3 pb-3">
          {iframeContent ? (
            <iframe
              srcDoc={iframeContent}
              sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
              className="w-full border-0 mt-2 rounded-md"
              style={{ minHeight: '100px' }}
              title="Email body"
              onLoad={(e) => {
                const iframe = e.target as HTMLIFrameElement;
                if (iframe.contentDocument?.body) {
                  iframe.style.height = `${iframe.contentDocument.body.scrollHeight + 16}px`;
                }
              }}
            />
          ) : email.body_text ? (
            <pre className="mt-2 text-sm whitespace-pre-wrap font-sans text-foreground">
              {email.body_text}
            </pre>
          ) : (
            <p className="mt-2 text-sm text-muted-foreground italic">
              Fără conținut
            </p>
          )}

          {email.attachments && email.attachments.length > 0 && (
            <EmailAttachmentList
              attachments={email.attachments}
              dealershipId={dealershipId}
            />
          )}
        </div>
      )}
    </div>
  );
}
